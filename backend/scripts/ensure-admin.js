const mongoose = require('mongoose');
const env = require('../config/env');
const connectDB = require('../config/db');
const User = require('../models/User');

function hasFlag(name) {
  return process.argv.slice(2).includes(name);
}

function getArgValue(name) {
  const args = process.argv.slice(2);
  const prefix = `${name}=`;
  const inline = args.find((a) => a.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const idx = args.indexOf(name);
  if (idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--')) return args[idx + 1];
  return '';
}

function usage() {
  console.log('Usage:');
  console.log('  node backend/scripts/ensure-admin.js --db dkarts            (preview only, no writes)');
  console.log('  node backend/scripts/ensure-admin.js --db dkarts --confirm  (create/fix admin account)');
  console.log('');
  console.log('Safety: --db is required and must be an explicit database name (e.g. dkarts).');
}

function isCaseInsensitiveMatch(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

async function main() {
  const confirm = hasFlag('--confirm');
  const help = hasFlag('--help') || hasFlag('-h');
  const targetDb = String(getArgValue('--db') || '').trim();

  if (help) {
    usage();
    process.exit(0);
  }

  // Explicit target DB is required to prevent accidental writes to the wrong database.
  if (!targetDb) {
    console.error('Missing required --db argument. Example: --db dkarts');
    usage();
    process.exit(1);
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(targetDb)) {
    console.error('Invalid --db value. Use a plain database name (letters/numbers/._-).');
    process.exit(1);
  }
  const protectedDbs = new Set(['test', 'admin', 'local', 'config']);
  if (protectedDbs.has(targetDb.toLowerCase())) {
    console.error(`Refusing to target protected/system database "${targetDb}".`);
    process.exit(1);
  }

  // Credentials are read from existing environment configuration (.env loaded by config/env.js,
  // with platform/Hostinger environment variables taking precedence).
  const adminEmailRaw = process.env.SEED_ADMIN_EMAIL || process.env.ADMIN_EMAIL || '';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || '';
  const adminEmail = String(adminEmailRaw).trim().toLowerCase();

  if (!adminEmail) {
    console.error('Admin email is not configured. Set SEED_ADMIN_EMAIL (or ADMIN_EMAIL) in environment.');
    process.exit(1);
  }
  if (!adminPassword) {
    console.error('Admin password is not configured. Set SEED_ADMIN_PASSWORD (or ADMIN_PASSWORD) in environment.');
    process.exit(1);
  }

  console.log('ensure-admin: starting');
  console.log(`mode=${confirm ? 'CONFIRM (writes enabled)' : 'PREVIEW (no writes)'}`);
  console.log(`nodeEnv=${env.nodeEnv}`);
  console.log(`targetDatabase=${targetDb}`);
  console.log(`adminEmailConfigured=${Boolean(adminEmail)}`);
  console.log(`adminPasswordConfigured=${Boolean(adminPassword)}`);

  await connectDB({ dbName: targetDb });
  const dbName = mongoose.connection.name || '(unknown)';
  console.log(`connectedDatabase=${dbName}`);

  // Hard safety gate: never write unless connected DB is the explicit target.
  if (dbName !== targetDb) {
    console.error(`Database target mismatch (expected "${targetDb}", connected "${dbName}"). No changes made.`);
    await mongoose.disconnect();
    process.exit(2);
  }

  // Case-insensitive lookup. Emails are stored lowercase by schema; normalize for deterministic match.
  const existing = await User.findOne({ email: adminEmail }).select('+password role email isVerified isBlocked name');

  if (!existing) {
    console.log('result=admin-user-not-found');
    console.log('plannedAction=create-admin-user (role=admin, isVerified=true, isBlocked=false)');
    if (!confirm) {
      console.log('No changes made. Re-run with --confirm to create the admin account.');
      await mongoose.disconnect();
      process.exit(0);
    }

    // Create using existing User model so password hashing middleware runs.
    const admin = new User({
      name: 'Admin',
      email: adminEmail,
      password: adminPassword,
      role: 'admin',
      isVerified: true,
      isBlocked: false,
    });
    await admin.save();

    // Post-check without exposing secrets.
    const created = await User.findOne({ email: adminEmail }).select('role isVerified isBlocked email');
    const ok = !!created && created.role === 'admin' && created.isVerified === true && created.isBlocked === false;
    console.log(`created=${ok}`);
    console.log(`postcheck.role=${created ? created.role : 'missing'}`);
    console.log(`postcheck.isVerified=${created ? created.isVerified : 'missing'}`);
    console.log(`postcheck.isBlocked=${created ? created.isBlocked : 'missing'}`);
    if (!ok) {
      console.error('Post-check failed. Admin account was not in expected state.');
      await mongoose.disconnect();
      process.exit(2);
    }

    console.log('Admin account created successfully. No credentials were printed.');
    await mongoose.disconnect();
    process.exit(0);
  }

  // Existing account found. Never overwrite password. Never modify customer accounts.
  console.log('result=account-found');
  console.log(`existing.role=${existing.role}`);
  console.log(`existing.isVerified=${Boolean(existing.isVerified)}`);
  console.log(`existing.isBlocked=${Boolean(existing.isBlocked)}`);
  console.log(`existing.hasPassword=${Boolean(existing.password)}`);

  if (existing.role !== 'admin') {
    console.error('Conflict: an existing non-admin account uses this email. No changes made (customer accounts are never modified).');
    await mongoose.disconnect();
    process.exit(3);
  }

  const needsVerify = existing.isVerified !== true;
  const needsUnblock = existing.isBlocked === true;
  const needsRole = existing.role !== 'admin'; // defensive

  if (!needsVerify && !needsUnblock && !needsRole) {
    console.log('No changes needed. Admin account already exists with expected flags. Password was not changed.');
    await mongoose.disconnect();
    process.exit(0);
  }

  console.log(`plannedAction=fix-admin-flags only (verify=${needsVerify}, unblock=${needsUnblock}, roleFix=${needsRole}); password will NOT be changed`);
  if (!confirm) {
    console.log('No changes made. Re-run with --confirm to apply the safe flag fix.');
    await mongoose.disconnect();
    process.exit(0);
  }

  // Minimal safe fix: only flags, never password, never customer accounts.
  if (needsRole) existing.role = 'admin';
  if (needsVerify) existing.isVerified = true;
  if (needsUnblock) existing.isBlocked = false;
  await existing.save();

  const reloaded = await User.findOne({ email: adminEmail }).select('role isVerified isBlocked');
  const ok = !!reloaded && reloaded.role === 'admin' && reloaded.isVerified === true && reloaded.isBlocked === false;
  console.log(`updated=${ok}`);
  console.log(`postcheck.role=${reloaded ? reloaded.role : 'missing'}`);
  console.log(`postcheck.isVerified=${reloaded ? reloaded.isVerified : 'missing'}`);
  console.log(`postcheck.isBlocked=${reloaded ? reloaded.isBlocked : 'missing'}`);
  if (!ok) {
    console.error('Post-check failed. Admin account was not in expected state.');
    await mongoose.disconnect();
    process.exit(2);
  }

  console.log('Admin account flags fixed. Password was not changed. No credentials were printed.');
  await mongoose.disconnect();
  process.exit(0);
}

main().catch(async (err) => {
  console.error('ensure-admin failed:', err && err.message ? err.message : String(err));
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
