const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const { MongoClient } = require(path.resolve(__dirname, '../node_modules/mongodb'));

const SOURCE_DB = 'test';
const DEST_DB = 'dkarts';
const COLLECTIONS = [
  'products',
  'categories',
  'banners',
  'deliverypricings',
  'coupons',
  'storesettings',
  'audits',
  'freeshippingpolicies',
  'galleryitems',
  'marketingcampaigns',
  'newslettersubscribers',
  'occasionreminders',
  'returnrequests',
  'reviews',
];

const PROTECTED_COLLECTIONS = new Set([
  'users', 'carts', 'wishlists', 'orders', 'payments', 'notifications',
  'addresses', 'backgroundjobs', 'bulkorders', 'couponredemptions', 'inventorytransactions',
]);

function redactMongoUri(uri = '') {
  // Redact credentials (username and password) if present.
  return String(uri).replace(/\/\/([^:/?#]+):([^@/]+)@/g, '//***:***@').replace(/\/\/([^@/]+)@/g, '//***@');
}

function safeMongoTarget(uri = '') {
  try {
    const redacted = redactMongoUri(uri);
    const withoutScheme = redacted.replace(/^mongodb(\+srv)?:\/\//, '');
    // Drop credentials entirely from display, keep host/db/options.
    return withoutScheme.includes('@') ? withoutScheme.split('@').pop() : withoutScheme;
  } catch {
    return '(unavailable)';
  }
}

function parseArgs(argv) {
  const args = new Set(argv.slice(2));
  return {
    dryRun: args.has('--dry-run'),
    confirm: args.has('--confirm'),
    help: args.has('--help') || args.has('-h'),
  };
}

function usage() {
  return [
    'Usage:',
    '  node backend/scripts/migrate-database.js --dry-run',
    '  node backend/scripts/migrate-database.js --confirm',
    '',
    'Safety:',
    '  --dry-run  reads and reports only; writes nothing to MongoDB',
    '  --confirm  required for actual migration writes (insertMany only)',
  ].join('\n');
}

function tsForFile(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    date.getFullYear() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) + '-' +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

function normalizeIndex(index) {
  const out = {
    name: index.name,
    key: index.key,
    unique: !!index.unique,
    sparse: !!index.sparse,
  };
  if (index.partialFilterExpression) out.partialFilterExpression = index.partialFilterExpression;
  if (index.collation) out.collation = index.collation;
  if (typeof index.expireAfterSeconds === 'number') out.expireAfterSeconds = index.expireAfterSeconds;
  return out;
}

function indexSignature(index) {
  // Signature for conflict detection on same key pattern.
  return JSON.stringify({
    key: index.key,
    unique: !!index.unique,
    sparse: !!index.sparse,
    partialFilterExpression: index.partialFilterExpression || null,
    collation: index.collation || null,
  });
}

function pickDocValue(doc, keyPath) {
  return keyPath.split('.').reduce((acc, part) => (acc == null ? acc : acc[part]), doc);
}

function keyValueFromDoc(doc, keySpec) {
  const parts = Object.keys(keySpec).map((k) => [k, pickDocValue(doc, k)]);
  return JSON.stringify(parts);
}

function hasNullishForUniqueKey(doc, keySpec) {
  // Mongo unique indexes allow multiple docs missing a field (unless partial/sparse rules apply),
  // but a true null/undefined in a conflicting shape is worth surfacing. Keep this conservative.
  return Object.keys(keySpec).some((k) => {
    const v = pickDocValue(doc, k);
    return v === undefined;
  });
}

async function collectCollectionReport(srcDb, destDb, name) {
  const src = srcDb.collection(name);
  const dest = destDb.collection(name);

  const [sourceCount, destinationCount, sourceIndexesRaw, destIndexesRaw, sourceIds, destIds] = await Promise.all([
    src.countDocuments(),
    dest.countDocuments(),
    src.indexes().catch((e) => {
      const msg = e && e.message ? e.message : String(e);
      if (e?.code === 26 || /ns does not exist/i.test(msg)) return [];
      throw new Error(`[${name}] failed to read source indexes: ${msg}`);
    }),
    dest.indexes().catch((e) => {
      const msg = e && e.message ? e.message : String(e);
      if (e?.code === 26 || /ns does not exist/i.test(msg)) return [];
      throw new Error(`[${name}] failed to read destination indexes: ${msg}`);
    }),
    src.find({}, { projection: { _id: 1 } }).map((d) => d._id).toArray(),
    dest.find({}, { projection: { _id: 1 } }).map((d) => d._id).toArray(),
  ]);

  const destIdSet = new Set(destIds.map((id) => String(id)));
  const duplicateIds = sourceIds.filter((id) => destIdSet.has(String(id))).map((id) => String(id));

  const sourceIndexes = sourceIndexesRaw.map(normalizeIndex);
  const destIndexes = destIndexesRaw.map(normalizeIndex);
  const destByName = new Map(destIndexes.map((i) => [i.name, i]));
  const destBySig = new Map(destIndexes.map((i) => [indexSignature(i), i]));

  const indexConflicts = [];
  for (const idx of sourceIndexes) {
    if (idx.name === '_id_') continue;
    const byName = destByName.get(idx.name);
    if (byName && indexSignature(byName) !== indexSignature(idx)) {
      indexConflicts.push({
        type: 'same_name_different_spec',
        index: idx.name,
        source: idx,
        destination: byName,
      });
    }
    const bySig = destBySig.get(indexSignature(idx));
    if (!byName && bySig && bySig.name !== idx.name) {
      indexConflicts.push({
        type: 'same_spec_different_name',
        index: idx.name,
        source: idx,
        destination: bySig,
      });
    }
  }

  // Check unique-key conflicts against existing destination data (only for unique indexes).
  const uniqueConflicts = [];
  for (const idx of sourceIndexes) {
    if (!idx.unique || idx.name === '_id_') continue;
    const keySpec = idx.key;
    const keyFields = Object.keys(keySpec);
    const projection = Object.fromEntries(keyFields.map((k) => [k, 1]));
    const srcDocs = await src.find({}, { projection }).toArray();
    // Skip if there is no actual source data to insert.
    const pendingSrcDocs = srcDocs.filter((d) => !destIdSet.has(String(d._id)));
    if (pendingSrcDocs.length === 0) continue;

    const values = [];
    const seenLocal = new Set();
    for (const doc of pendingSrcDocs) {
      if (hasNullishForUniqueKey(doc, keySpec)) continue;
      const kv = keyValueFromDoc(doc, keySpec);
      if (seenLocal.has(kv)) {
        uniqueConflicts.push({ index: idx.name, key: keySpec, reason: 'duplicate_unique_value_within_source_batch', sample: kv });
        continue;
      }
      seenLocal.add(kv);
      values.push(kv);
    }
    if (values.length === 0) continue;

    // Query destination for existing docs having any of these key combos.
    // For single-field unique indexes use $in; for compound keys use $or.
    let existing = [];
    if (keyFields.length === 1) {
      const field = keyFields[0];
      const fieldValues = pendingSrcDocs
        .filter((d) => !hasNullishForUniqueKey(d, keySpec))
        .map((d) => pickDocValue(d, field));
      existing = await dest.find({ [field]: { $in: fieldValues } }, { projection }).limit(5).toArray();
    } else {
      const ors = pendingSrcDocs
        .filter((d) => !hasNullishForUniqueKey(d, keySpec))
        .map((d) => Object.fromEntries(keyFields.map((k) => [k, pickDocValue(d, k)])));
      // Chunk $or to avoid huge queries.
      for (let i = 0; i < ors.length && existing.length < 5; i += 200) {
        const chunk = ors.slice(i, i + 200);
        if (chunk.length === 0) continue;
        const found = await dest.find({ $or: chunk }, { projection }).limit(5 - existing.length).toArray();
        existing.push(...found);
      }
    }
    if (existing.length > 0) {
      uniqueConflicts.push({
        index: idx.name,
        key: keySpec,
        reason: 'unique_key_conflict_with_existing_destination_documents',
        sampleExistingCount: existing.length,
      });
    }
  }

  return {
    collection: name,
    sourceCount,
    destinationCount,
    sourceIdCount: sourceIds.length,
    destinationIdCount: destIds.length,
    duplicateIdCount: duplicateIds.length,
    duplicateIds: duplicateIds.slice(0, 20),
    sourceIndexes,
    destinationIndexes: destIndexes,
    indexConflicts,
    uniqueConflicts,
  };
}

function printCollectionSummary(report) {
  console.log(`\n[${report.collection}]`);
  console.log(`  source(test):      ${report.sourceCount}`);
  console.log(`  destination(dkarts): ${report.destinationCount}`);
  console.log(`  duplicate _id(s):  ${report.duplicateIdCount}`);
  console.log(`  source indexes:    ${report.sourceIndexes.length}`);
  console.log(`  dest indexes:      ${report.destinationIndexes.length}`);
  console.log(`  index conflicts:   ${report.indexConflicts.length}`);
  console.log(`  unique conflicts:  ${report.uniqueConflicts.length}`);
  if (report.duplicateIds.length > 0) {
    console.log(`  sample duplicate _ids: ${report.duplicateIds.join(', ')}`);
  }
  for (const c of report.indexConflicts) {
    console.log(`  ! index conflict (${c.type}) on ${c.index}`);
  }
  for (const c of report.uniqueConflicts) {
    console.log(`  ! unique conflict on ${c.index} (${c.reason})`);
  }
}

async function main() {
  const { dryRun, confirm, help } = parseArgs(process.argv);
  if (help || (!dryRun && !confirm)) {
    console.log(usage());
    process.exit(help ? 0 : 1);
  }
  if (dryRun && confirm) {
    console.error('Choose only one mode: --dry-run OR --confirm');
    process.exit(1);
  }

  // Load backend/.env without overriding existing environment variables.
  dotenv.config({ path: path.resolve(__dirname, '..', '.env'), override: false });

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is missing. Set it in environment or backend/.env.');
    process.exit(1);
  }

  const startedAt = new Date();
  const mode = dryRun ? 'dry-run' : 'confirm';
  console.log(`DKS MongoDB migration (${mode})`);
  console.log(`Source DB: ${SOURCE_DB}`);
  console.log(`Destination DB: ${DEST_DB}`);
  console.log(`Collections (in scope): ${COLLECTIONS.join(', ')}`);
  console.log(`Protected (never modified): ${[...PROTECTED_COLLECTIONS].join(', ')}`);
  console.log(`Mongo URI configured: ${Boolean(uri)} (credentials redacted)`);
  console.log(`Mongo target: ${safeMongoTarget(uri)}`);

  for (const name of COLLECTIONS) {
    if (PROTECTED_COLLECTIONS.has(name)) {
      throw new Error(`Refusing to run: ${name} is protected but was included in scope.`);
    }
  }

  const client = new MongoClient(uri);
  await client.connect();
  try {
    const srcDb = client.db(SOURCE_DB);
    const destDb = client.db(DEST_DB);

    // Safety: ensure same-cluster/db names are distinct.
    if (SOURCE_DB === DEST_DB) {
      throw new Error('Source and destination database names must be different.');
    }

    const reports = [];
    for (const name of COLLECTIONS) {
      const report = await collectCollectionReport(srcDb, destDb, name);
      reports.push(report);
      printCollectionSummary(report);
    }

    const totalDuplicateIds = reports.reduce((n, r) => n + r.duplicateIdCount, 0);
    const totalIndexConflicts = reports.reduce((n, r) => n + r.indexConflicts.length, 0);
    const totalUniqueConflicts = reports.reduce((n, r) => n + r.uniqueConflicts.length, 0);
    const hasBlockingConflicts = totalDuplicateIds > 0 || totalIndexConflicts > 0 || totalUniqueConflicts > 0;

    const plan = reports.map((r) => ({
      collection: r.collection,
      sourceCount: r.sourceCount,
      destinationCountBefore: r.destinationCount,
      duplicateIdCount: r.duplicateIdCount,
      indexConflicts: r.indexConflicts.length,
      uniqueConflicts: r.uniqueConflicts.length,
      plannedAction: hasBlockingConflicts ? 'BLOCKED' : (r.sourceCount === 0 ? 'no-documents (indexes/report only)' : 'insert missing docs by _id'),
    }));

    const reportDoc = {
      script: 'backend/scripts/migrate-database.js',
      mode,
      startedAt: startedAt.toISOString(),
      sourceDb: SOURCE_DB,
      destinationDb: DEST_DB,
      collections: COLLECTIONS,
      protectedCollections: [...PROTECTED_COLLECTIONS],
      precheck: {
        totalDuplicateIds,
        totalIndexConflicts,
        totalUniqueConflicts,
        blockingConflicts: hasBlockingConflicts,
      },
      plan,
      collectionReports: reports,
      migration: null,
      completedAt: null,
      status: 'prechecked',
    };

    const reportDir = path.resolve(__dirname, '../migration-reports');
    fs.mkdirSync(reportDir, { recursive: true });
    const reportPath = path.join(reportDir, `migrate-${SOURCE_DB}-to-${DEST_DB}-${mode}-${tsForFile(startedAt)}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(reportDoc, null, 2));
    console.log(`\nPre-migration report written: ${path.relative(process.cwd(), reportPath)}`);

    if (hasBlockingConflicts) {
      console.error('\nMigration blocked due to conflicts. No data was written.');
      console.error(` duplicate _id conflicts: ${totalDuplicateIds}`);
      console.error(` index conflicts:        ${totalIndexConflicts}`);
      console.error(` unique key conflicts:   ${totalUniqueConflicts}`);
      reportDoc.status = 'blocked';
      reportDoc.completedAt = new Date().toISOString();
      fs.writeFileSync(reportPath, JSON.stringify(reportDoc, null, 2));
      process.exit(2);
    }

    if (dryRun) {
      console.log('\nDry-run complete. No data was written to MongoDB.');
      reportDoc.status = 'dry-run-complete';
      reportDoc.completedAt = new Date().toISOString();
      fs.writeFileSync(reportPath, JSON.stringify(reportDoc, null, 2));
      await client.close();
      return;
    }

    // CONFIRM mode: write only after explicit --confirm.
    console.log('\nConfirmation flag received. Starting migration (insert-only, no deletes/drops)...');
    const migrationResults = [];
    for (const name of COLLECTIONS) {
      const src = srcDb.collection(name);
      const dest = destDb.collection(name);
      const before = await dest.countDocuments();
      const sourceCount = await src.countDocuments();

      if (sourceCount === 0) {
        migrationResults.push({ collection: name, sourceCount, destinationCountBefore: before, insertedCount: 0, destinationCountAfter: before, status: 'skipped-empty-source' });
        console.log(`[${name}] source empty -> inserted 0`);
        continue;
      }

      // Re-check duplicates immediately before insert (race-safety).
      const srcIds = await src.find({}, { projection: { _id: 1 } }).map((d) => d._id).toArray();
      const destIds = await dest.find({}, { projection: { _id: 1 } }).map((d) => d._id).toArray();
      const destIdSet = new Set(destIds.map((id) => String(id)));
      const dupes = srcIds.filter((id) => destIdSet.has(String(id)));
      if (dupes.length > 0) {
        throw new Error(`[${name}] duplicate _id(s) detected immediately before insert (count=${dupes.length}). Migration stopped.`);
      }

      // Fetch full BSON documents from source. No JSON serialization.
      const docs = await src.find({}).toArray();
      if (docs.length !== sourceCount) {
        throw new Error(`[${name}] source count changed during read (expected ${sourceCount}, got ${docs.length}). Migration stopped.`);
      }

      let insertedCount = 0;
      try {
        const result = await dest.insertMany(docs, { ordered: true });
        insertedCount = result.insertedCount || 0;
      } catch (err) {
        // insertMany may partially insert in ordered mode; report clearly.
        const partial = err && err.result && typeof err.result.nInserted === 'number' ? err.result.nInserted : undefined;
        const dupKey = err && (err.code === 11000 || /duplicate key/i.test(err.message || ''));
        const detail = dupKey ? 'duplicate key error' : 'insert error';
        const after = await dest.countDocuments().catch(() => null);
        migrationResults.push({ collection: name, sourceCount, destinationCountBefore: before, insertedCount: partial ?? 0, destinationCountAfter: after, status: 'error', error: `${detail}: ${err.message}` });
        reportDoc.migration = { results: migrationResults, error: { collection: name, message: err.message, code: err.code } };
        reportDoc.status = 'error-stopped';
        reportDoc.completedAt = new Date().toISOString();
        fs.writeFileSync(reportPath, JSON.stringify(reportDoc, null, 2));
        console.error(`\n[${name}] ${detail}. Migration stopped.`);
        console.error(` inserted before error: ${partial ?? 'unknown'}`);
        console.error(` destination count before: ${before}, after: ${after}`);
        console.error(` error: ${err.message}`);
        throw err;
      }

      const after = await dest.countDocuments();
      if (insertedCount !== docs.length) {
        throw new Error(`[${name}] insertedCount (${insertedCount}) != source docs (${docs.length}). Migration stopped.`);
      }
      if (after !== before + insertedCount) {
        throw new Error(`[${name}] destination count mismatch after insert (before=${before}, inserted=${insertedCount}, after=${after}).`);
      }
      migrationResults.push({ collection: name, sourceCount, destinationCountBefore: before, insertedCount, destinationCountAfter: after, status: 'migrated' });
      console.log(`[${name}] inserted ${insertedCount} (dest ${before} -> ${after})`);
    }

    reportDoc.migration = { results: migrationResults };
    reportDoc.status = 'migrated';
    reportDoc.completedAt = new Date().toISOString();
    fs.writeFileSync(reportPath, JSON.stringify(reportDoc, null, 2));

    console.log('\nMigration report');
    console.log('collection | source | dest_before | inserted | dest_after | status');
    for (const r of migrationResults) {
      console.log(`${r.collection} | ${r.sourceCount} | ${r.destinationCountBefore} | ${r.insertedCount} | ${r.destinationCountAfter} | ${r.status}`);
    }
    console.log(`\nFinal report written: ${path.relative(process.cwd(), reportPath)}`);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('\nMigration failed:', err && err.message ? err.message : err);
  process.exit(1);
});
