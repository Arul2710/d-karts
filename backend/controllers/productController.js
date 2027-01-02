const Product = require('../models/Product');
const Category = require('../models/Category');
const asyncHandler = require('../utils/asyncHandler');

const Order = require('../models/Order');

exports.listProducts = asyncHandler(async (req, res) => {
  const { q, category, recipient, occasion, minPrice, maxPrice, minRating, color, availability, sort, filter, collection, page = 1, limit = 12 } = req.query;
  const query = { isActive: true };
  if (q) query.$text = { $search: q };
  if (category) {
    const raw = String(category).trim();
    const norm = (s) => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
    const base = (s) => norm(s).replace(/\b(gifts|gift|collection|collections)\b/g, '').replace(/\s+/g, ' ').trim();
    const alias = {
      'personalized gifts': 'customizable gifts', 'personalized gift': 'customizable gifts', 'personalised gifts': 'customizable gifts',
      'customizable gifts': 'personalized gifts', 'customised gifts': 'personalized gifts', 'customized gifts': 'personalized gifts',
    };
    const wanted = norm(raw);
    const alt = alias[wanted];
    const wantedSet = new Set([wanted, alt, base(wanted), base(alt)].filter(Boolean));
    const esc = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const loose = new RegExp(`^${esc.replace(/[-\s]+/g, '[-\\s]+')}$`, 'i');
    let cat = await Category.findOne({ $or: [{ slug: raw.toLowerCase() }, { name: raw }] });
    if (!cat) cat = await Category.findOne({ $or: [{ slug: loose }, { name: loose }] });
    if (!cat) {
      const allCats = await Category.find({ isActive: true }).select('_id name slug parent').lean();
      const byNorm = allCats.filter((c) => {
        const names = [norm(c.name), norm(c.slug), base(c.name), base(c.slug), norm(alias[norm(c.name)] || ''), base(alias[norm(c.name)] || '')];
        return names.some((n) => n && wantedSet.has(n));
      });
      const matches = byNorm.length ? byNorm : allCats.filter((c) => {
        const n = norm(c.name); const b = base(c.name);
        return [...wantedSet].some((w) => (n && (n === w || n.includes(w) || w.includes(n))) || (b && w && (b === w || b === base(w))));
      });
      if (matches.length) {
        const ids = matches.map((m) => m._id);
        const childIds = await Category.find({ parent: { $in: ids }, isActive: true }).distinct('_id');
        query.category = { $in: [...ids, ...childIds] };
      } else {
        const baseRaw = base(raw);
        const baseEsc = baseRaw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const occRe = baseEsc ? new RegExp(`^${baseEsc.replace(/\s+/g, '[-\\s]+')}$`, 'i') : null;
        if (occRe) {
          const looseRe = new RegExp(baseEsc.replace(/\s+/g, '[-\\s]+'), 'i');
          query.$and = [...(query.$and || []), { $or: [{ occasions: occRe }, { occasions: looseRe }, { tags: occRe }, { tags: looseRe }, { subcategory: occRe }, { subcategory: looseRe }] }];
        } else {
          query.category = { $in: [] };
        }
      }
    } else {
      const childIds = await Category.find({ parent: cat._id, isActive: true }).distinct('_id');
      query.category = childIds.length ? { $in: [cat._id, ...childIds] } : cat._id;
    }
  }
  if (occasion) query.occasions = occasion;
  const addOr = (conditions) => { query.$and = [...(query.$and || []), { $or: conditions }]; };
  if (recipient) {
    const raw = String(recipient).trim();
    const norm = (s) => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
    const r = norm(raw);
    const map = {
      boyfriend: ['boyfriend', 'men', 'him', 'male'],
      girlfriend: ['girlfriend', 'women', 'her', 'female'],
      husband: ['husband', 'men', 'him', 'male', 'couple'],
      wife: ['wife', 'women', 'her', 'female', 'couple'],
      'best friend': ['best friend', 'best friends', 'friend', 'friends'],
      'best friends': ['best friend', 'best friends', 'friend', 'friends'],
      kids: ['kids', 'kid', 'children', 'child'],
      parents: ['parents', 'parent', 'mom', 'dad', 'mother', 'father'],
      brother: ['brother', 'sibling'],
      sister: ['sister', 'sibling'],
      men: ['men', 'man', 'boyfriend', 'husband', 'him', 'male'],
      women: ['women', 'woman', 'girlfriend', 'wife', 'her', 'female'],
      couple: ['couple', 'couples', 'husband', 'wife', 'partner'],
      friend: ['friend', 'friends', 'best friend', 'best friends'],
    };
    const terms = [...new Set([r, ...(map[r] || []), raw.replace(/-/g, ' ').trim().toLowerCase()])].filter(Boolean);
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[-\\s]+');
    const rxes = terms.map((t) => new RegExp(`(^|[^a-z0-9])${esc(t)}([^a-z0-9]|$)`, 'i'));
    const loose = terms.map((t) => new RegExp(esc(t), 'i'));
    addOr([
      ...rxes.flatMap((rx) => [{ recipients: rx }, { tags: rx }, { 'seo.keywords': rx }, { occasions: rx }]),
      ...loose.flatMap((rx) => [{ name: rx }, { description: rx }, { subcategory: rx }]),
    ]);
  }
  if (color) query.colors = color;
  if (minPrice || maxPrice) query.price = { ...(minPrice ? { $gte: Number(minPrice) } : {}), ...(maxPrice ? { $lte: Number(maxPrice) } : {}) };
  if (minRating) query.ratingAvg = { $gte: Number(minRating) };
  if (availability === 'in-stock') query.stock = { $gt: 0 };
  if (availability === 'out-of-stock') query.stock = { $lte: 0 };
  if (filter === 'new') query.isNew = true;
  if (filter === 'trending') addOr([{ tags: 'trending' }, { isFeatured: true }]);
  if (filter === 'featured') query.isFeatured = true;
  if (collection === 'premium') query.price = { ...(query.price || {}), $gte: Math.max(2000, Number(minPrice || 0)) };
  const collectionMatchers = {
    'custom-hampers': /(personaliz|personalised|customi[sz]e|customi[sz]able|hamper)/i,
    'anime-collectibles': /(anime|katana|cosplay|manga|figurine|action figure)/i,
    'diecast-vehicles': /(die\s*-?\s*cast|\bdiecast\b|scale model|hot\s*wheels|\bhotwheels\b|miniature (car|bike|vehicle)|toy (car|bike|vehicle)|(model|super)\s*(car|bike|cars|bikes)|\b(cars?|bikes?|vehicles?)\b)/i,
    'martial-arts': /(silambam|martial art|kalaripayattu|nunchaku|bo staff|training stick)/i,
    'rc-toys': /(remote control|\brc\s|\btoy\b|\btoys\b)/i,
  };
  if (collection && collectionMatchers[collection]) {
    const rx = collectionMatchers[collection];
    const cats = await Category.find({ isActive: true, $or: [{ name: rx }, { slug: rx }] }).select('_id').lean();
    const catIds = cats.map((c) => c._id);
    const children = catIds.length ? await Category.find({ parent: { $in: catIds }, isActive: true }).distinct('_id') : [];
    const allCatIds = [...catIds, ...children];
    addOr([
      ...(allCatIds.length ? [{ category: { $in: allCatIds } }] : []),
      { name: rx }, { slug: rx }, { subcategory: rx }, { description: rx }, { shortDescription: rx }, { tags: rx },
    ]);
  }

  const sortMap = { newest: { createdAt: -1 }, 'price-asc': { price: 1 }, 'price-desc': { price: -1 }, popularity: { ratingCount: -1 }, rating: { ratingAvg: -1 }, featured: { isFeatured: -1, isBestseller: -1 } };
  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(48, Math.max(1, Number(limit) || 12));
  const skip = (pageNum - 1) * limitNum;

  if (filter === 'bestsellers') {
    const sales = await Order.aggregate([
      { $match: { paymentStatus: { $in: ['Successful', 'Refunded', 'Partially Refunded'] }, status: { $nin: ['Cancelled'] } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.product', units: { $sum: '$items.quantity' } } },
      { $sort: { units: -1 } },
    ]);
    const rankedIds = sales.map((s) => s._id).filter(Boolean);
    const bestsellerQuery = { ...query, ...(rankedIds.length ? { $and: [...(query.$and || []), { $or: [{ _id: { $in: rankedIds } }, { isBestseller: true }] }] } : { isBestseller: true }) };
    const total = await Product.countDocuments(bestsellerQuery);
    const candidates = await Product.find(bestsellerQuery).populate('category', 'name slug').select('name slug price compareAtPrice images category ratingAvg ratingCount stock badge isNew isFeatured isBestseller tags').lean();
    const rank = new Map(rankedIds.map((id, i) => [String(id), i]));
    candidates.sort((a, b) => {
      const ra = rank.has(String(a._id)) ? rank.get(String(a._id)) : Number.MAX_SAFE_INTEGER;
      const rb = rank.has(String(b._id)) ? rank.get(String(b._id)) : Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return (b.ratingCount || 0) - (a.ratingCount || 0);
    });
    const items = candidates.slice(skip, skip + limitNum);
    return res.json({ success: true, data: { items, total, page: pageNum, totalPages: Math.ceil(total / limitNum) } });
  }

  let [items, total] = await Promise.all([
    Product.find(query).populate('category', 'name slug').sort(sortMap[sort] || sortMap.featured).skip(skip).limit(limitNum),
    Product.countDocuments(query),
  ]);
  if (category && !items.length) {
    const raw = String(category).trim();
    const norm = (s) => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
    const base = (s) => norm(s).replace(/\b(gifts|gift|collection|collections)\b/g, '').replace(/\s+/g, ' ').trim();
    const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const phrase = new RegExp(escaped.replace(/[-\s]+/g, '[-\\s]+'), 'i');
    const words = raw.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !['gift', 'gifts', 'the', 'and', 'for'].includes(w));
    const wordRe = words.length ? new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i') : phrase;
    const cats = await Category.find({ $or: [{ slug: phrase }, { name: phrase }, { slug: wordRe }, { name: wordRe }] }).select('_id').lean();
    const catIds = cats.map((c) => c._id);
    const children = catIds.length ? await Category.find({ parent: { $in: catIds } }).distinct('_id') : [];
    const allCatIds = [...catIds, ...children];
    if (allCatIds.length) {
      const looseQuery = { ...query };
      looseQuery.category = { $in: allCatIds };
      [items, total] = await Promise.all([
        Product.find(looseQuery).populate('category', 'name slug').sort(sortMap[sort] || sortMap.featured).skip(skip).limit(limitNum),
        Product.countDocuments(looseQuery),
      ]);
    }
    if (!items.length) {
      const baseRaw = base(raw);
      const baseEsc = baseRaw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (baseEsc) {
        const occRe = new RegExp(`^${baseEsc.replace(/\s+/g, '[-\\s]+')}$`, 'i');
        const looseRe = new RegExp(baseEsc.replace(/\s+/g, '[-\\s]+'), 'i');
        const looseQuery = { ...query };
        delete looseQuery.category;
        looseQuery.$and = [...(looseQuery.$and || []), { $or: [{ occasions: occRe }, { occasions: looseRe }, { tags: occRe }, { tags: looseRe }, { subcategory: occRe }, { subcategory: looseRe }, { name: looseRe }] }];
        [items, total] = await Promise.all([
          Product.find(looseQuery).populate('category', 'name slug').sort(sortMap[sort] || sortMap.featured).skip(skip).limit(limitNum),
          Product.countDocuments(looseQuery),
        ]);
      }
    }
  }
  if (q && !items.length) {
    const escaped = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const partial = new RegExp(escaped, 'i');
    const categories = await Category.find({ name: partial }).distinct('_id');
    const children = categories.length ? await Category.find({ parent: { $in: categories } }).distinct('_id') : [];
    const fallbackQuery = { ...query };
    delete fallbackQuery.$text;
    fallbackQuery.$or = [
      { name: partial }, { slug: partial }, { sku: partial }, { subcategory: partial }, { description: partial }, { shortDescription: partial }, { tags: partial },
      ...([...categories, ...children].length ? [{ category: { $in: [...categories, ...children] } }] : []),
    ];
    [items, total] = await Promise.all([
      Product.find(fallbackQuery).populate('category', 'name slug').sort(sortMap[sort] || sortMap.featured).skip(skip).limit(limitNum),
      Product.countDocuments(fallbackQuery),
    ]);
  }
  res.json({ success: true, data: { items, total, page: pageNum, totalPages: Math.ceil(total / limitNum) } });
});

exports.getProductBySlug = asyncHandler(async (req, res) => {
  const product = await Product.findOne({ slug: req.params.slug, isActive: true }).populate('category', 'name slug parent');
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

  const base = { isActive: true, _id: { $ne: product._id } };
  const picked = new Set([String(product._id)]);
  const related = [];
  const pushUnique = (items) => {
    for (const p of items) {
      const id = String(p._id);
      if (picked.has(id)) continue;
      picked.add(id);
      related.push(p);
      if (related.length >= 8) break;
    }
  };

  const catId = product.category?._id || product.category;
  const price = Number(product.price || 0);
  if (catId) {
    const sameCat = await Product.find({ ...base, category: catId })
      .populate('category', 'name slug')
      .sort({ isBestseller: -1, ratingAvg: -1, createdAt: -1 })
      .limit(12)
      .lean();
    sameCat.sort((a, b) => (Number(b.isBestseller) - Number(a.isBestseller)) || ((Number(b.ratingAvg || 0)) - (Number(a.ratingAvg || 0))) || (Math.abs(Number(a.price || 0) - price) - Math.abs(Number(b.price || 0) - price)));
    pushUnique(sameCat);

    if (related.length < 8) {
      const catDoc = product.category?.parent !== undefined ? product.category : await Category.findById(catId).select('parent').lean();
      if (catDoc?.parent) {
        const siblingCats = await Category.find({ parent: catDoc.parent, isActive: true, _id: { $ne: catId } }).distinct('_id');
        if (siblingCats.length) {
          const sib = await Product.find({ ...base, category: { $in: siblingCats } })
            .populate('category', 'name slug')
            .sort({ isBestseller: -1, ratingAvg: -1, createdAt: -1 })
            .limit(12)
            .lean();
          sib.sort((a, b) => (Math.abs(Number(a.price || 0) - price) - Math.abs(Number(b.price || 0) - price)) || ((Number(b.ratingAvg || 0)) - (Number(a.ratingAvg || 0))));
          pushUnique(sib);
        }
      }
    }
  }

  if (related.length < 8) {
    const delta = Math.max(Math.round(price * 0.3), 300);
    const priceMatches = await Product.find({
      ...base,
      ...(catId ? { category: { $ne: catId } } : {}),
      price: { $gte: Math.max(0, price - delta), $lte: price + delta }
    })
      .populate('category', 'name slug')
      .sort({ isBestseller: -1, ratingAvg: -1, createdAt: -1 })
      .limit(12)
      .lean();
    priceMatches.sort((a, b) => (Math.abs(Number(a.price || 0) - price) - Math.abs(Number(b.price || 0) - price)) || ((Number(b.ratingAvg || 0)) - (Number(a.ratingAvg || 0))));
    pushUnique(priceMatches);
  }

  if (related.length < 4 && (product.occasions || []).length) {
    const occ = await Product.find({ ...base, occasions: { $in: product.occasions } })
      .populate('category', 'name slug')
      .sort({ isBestseller: -1, ratingAvg: -1, createdAt: -1 })
      .limit(8)
      .lean();
    pushUnique(occ);
  }

  res.json({ success: true, data: { product, related: related.slice(0, 8) } });
});
