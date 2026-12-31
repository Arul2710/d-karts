const StoreSettings = require('../models/StoreSettings');
const Product = require('../models/Product');
const { availableStock } = require('./productInventory');

const GIFT_WRAP_FEE = 30;

const getConfig = async () => {
  const settings = await StoreSettings.findOne({ key: 'default' }).select('freeGift').lean();
  const fg = settings?.freeGift || {};
  return {
    enabled: !!fg.enabled,
    minCartValue: Math.max(0, Number(fg.minCartValue || 0)),
    productId: fg.product?._id ? String(fg.product._id) : (fg.product ? String(fg.product) : ''),
    message: String(fg.message || '').trim(),
  };
};

const paidItems = (items = []) => (items || []).filter((i) => !i.isFreeGift);
const cartValue = (items = []) => paidItems(items).reduce((s, i) => s + Number(i?.product?.price || i?.price || 0) * Number(i.quantity || 0) + (i.giftWrap ? GIFT_WRAP_FEE * Number(i.quantity || 0) : 0), 0);

const toGiftProduct = (p) => p ? ({
  _id: p._id,
  id: p._id,
  name: p.name,
  slug: p.slug,
  price: Number(p.price || 0),
  images: (p.images || []).slice(0, 1).map((img) => ({ url: img.url })),
  image: p.images?.[0]?.url || '',
  stock: Number(p.stock || 0),
} ) : null;

const buildOffer = async (items = []) => {
  const cfg = await getConfig();
  const base = { enabled: false, eligible: false, minCartValue: 0, cartValue: cartValue(items), remaining: 0, giftProduct: null, message: '', claimed: paidItems(items).length > 0 && (items || []).some((i) => i.isFreeGift) };
  if (!cfg.enabled || !cfg.productId || cfg.minCartValue <= 0) return base;
  const product = await Product.findById(cfg.productId).select('name slug price images stock isActive');
  if (!product || !product.isActive) return { ...base, minCartValue: cfg.minCartValue, message: cfg.message };
  const value = cartValue(items);
  const remaining = Math.max(0, cfg.minCartValue - value);
  const eligible = value >= cfg.minCartValue && availableStock(product) >= 1;
  const claimed = (items || []).some((i) => i.isFreeGift && String(i.product?._id || i.product) === String(product._id));
  return {
    enabled: true,
    eligible,
    minCartValue: cfg.minCartValue,
    cartValue: value,
    remaining,
    giftProduct: toGiftProduct(product),
    message: cfg.message,
    claimed,
    outOfStock: availableStock(product) < 1,
  };
};

const syncCartFreeGift = async (cart) => {
  const items = cart?.items || [];
  const hadGift = items.some((i) => i.isFreeGift);
  if (!hadGift) return { changed: false, offer: await buildOffer(items) };
  const cfg = await getConfig();
  const offerBase = await buildOffer(items.filter((i) => !i.isFreeGift));
  const keep = (() => {
    if (!cfg.enabled || !cfg.productId || cfg.minCartValue <= 0) return false;
    const gift = items.find((i) => i.isFreeGift);
    if (!gift) return false;
    if (String(gift.product?._id || gift.product) !== cfg.productId) return false;
    if (offerBase.cartValue < cfg.minCartValue) return false;
    const stock = Number(gift.product?.stock ?? 0);
    // if product not populated, be conservative: require re-check via offerBase.giftProduct
    if (offerBase.outOfStock) return false;
    return offerBase.giftProduct && String(offerBase.giftProduct._id) === cfg.productId;
  })();
  if (!keep) {
    cart.items = items.filter((i) => !i.isFreeGift);
    cart.markModified('items');
    return { changed: true, offer: await buildOffer(cart.items) };
  }
  // normalize free gift qty/flags
  let changed = false;
  for (const item of cart.items) {
    if (!item.isFreeGift) continue;
    if (item.quantity !== 1) { item.quantity = 1; changed = true; }
    if (item.giftWrap) { item.giftWrap = false; changed = true; }
    if (item.greetingCard) { item.greetingCard = false; changed = true; }
    if (item.message) { item.message = ''; changed = true; }
  }
  if (changed) cart.markModified('items');
  return { changed, offer: await buildOffer(cart.items) };
};

const applyFreeGift = async (cart) => {
  const cfg = await getConfig();
  if (!cfg.enabled || !cfg.productId || cfg.minCartValue <= 0) {
    const err = new Error('Free gift offer is not available');
    err.statusCode = 400; throw err;
  }
  const items = cart?.items || [];
  const value = cartValue(items);
  if (value < cfg.minCartValue) {
    const err = new Error(`Add Rs. ${Math.ceil(cfg.minCartValue - value)} more to claim the free gift`);
    err.statusCode = 400; throw err;
  }
  const product = await Product.findById(cfg.productId);
  if (!product || !product.isActive) { const err = new Error('Free gift is not available'); err.statusCode = 400; throw err; }
  if (availableStock(product) < 1) { const err = new Error('Free gift is out of stock'); err.statusCode = 400; throw err; }
  // remove any existing free gift then add correct one
  cart.items = (cart.items || []).filter((i) => !i.isFreeGift);
  cart.items.push({ product: product._id, quantity: 1, color: product.colors?.[0] || '', personalization: {}, giftWrap: false, greetingCard: false, message: '', isFreeGift: true });
  cart.markModified('items');
  return buildOffer(cart.items);
};

module.exports = { buildOffer, syncCartFreeGift, applyFreeGift, cartValue, paidItems, GIFT_WRAP_FEE };
