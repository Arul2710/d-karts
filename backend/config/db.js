const mongoose = require('mongoose');
const env = require('./env');

let listenersAttached = false;

function redactMongoUri(uri = '') {
  return uri.replace(/\/\/([^:@/]+):([^@/]+)@/, '//$1:***@');
}

function safeMongoError(err) {
  if (!err) return 'Unknown MongoDB error';
  const parts = [err.message || String(err)];
  if (err.code) parts.push(`code=${err.code}`);
  if (err.name && err.name !== 'Error') parts.push(`name=${err.name}`);
  return parts.join(' | ');
}

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;
  const conn = mongoose.connection;
  conn.on('connected', () => {
    console.log(`[mongo] connected (readyState=${conn.readyState})`);
  });
  conn.on('disconnected', () => {
    console.warn(`[mongo] disconnected (readyState=${conn.readyState})`);
  });
  conn.on('error', (err) => {
    console.error(`[mongo] error (readyState=${conn.readyState}): ${safeMongoError(err)}`);
  });
}

function useAtlasSrvUri(uri) {
  // Atlas seedlist URIs copied from older setups can fail TLS/selection on
  // networks where the SRV connection method is required.
  const match = uri.match(/^mongodb:\/\/([^/]+)\/([^?]*)(?:\?(.*))?$/i);
  if (!match) return uri;

  const [, authority, database, rawOptions = ''] = match;
  const hostStart = authority.lastIndexOf('@') + 1;
  const hosts = authority.slice(hostStart).split(',');
  const firstHost = hosts[0].split(':')[0];
  const srvHost = firstHost.replace(/-shard-00-00(?=\.)/i, '');
  if (srvHost === firstHost || !/\.mongodb\.net$/i.test(srvHost)) return uri;

  const credentials = authority.slice(0, hostStart);
  const options = new URLSearchParams(rawOptions);
  options.delete('replicaSet');
  const query = options.toString();
  return `mongodb+srv://${credentials}${srvHost}/${database}${query ? `?${query}` : ''}`;
}

async function connectDB(options = {}) {
  attachConnectionListeners();
  const requestedDbName = typeof options.dbName === 'string' && options.dbName.trim() ? options.dbName.trim() : undefined;

  if (mongoose.connection.readyState === 1) {
    const currentDb = mongoose.connection.name || '';
    if (requestedDbName && currentDb !== requestedDbName) {
      throw new Error(`MongoDB already connected to a different database (${currentDb || 'unknown'}).`);
    }
    console.log(`[mongo] already connected (readyState=${mongoose.connection.readyState})`);
    return mongoose.connection;
  }

  if (!env.mongoUri) {
    throw new Error('MONGODB_URI not set; cannot connect to database.');
  }

  const configuredUri = env.mongoUri.trim();
  const dbName = configuredUri.split('/')[3]?.split('?')[0] || '';
  console.log('MongoDB URI configured:', Boolean(configuredUri));
  console.log('MongoDB URI protocol:', configuredUri.split('://')[0] || 'unknown');
  console.log('MongoDB URI contains database:', dbName ? 'yes' : 'no');
  if (requestedDbName) console.log(`MongoDB target database override requested: ${requestedDbName}`);
  console.log(`[mongo] connecting (readyState=${mongoose.connection.readyState})`);
  if (!dbName && !requestedDbName) console.warn('MongoDB URI is missing a database name. Example: ...mongodb.net/dks_gifts?...');
  const uri = useAtlasSrvUri(configuredUri);
  if (uri !== configuredUri) {
    console.warn(`Converted legacy Atlas seedlist to SRV URI: ${redactMongoUri(uri)}`);
  }

  const connectOptions = {
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
    family: 4,
  };
  if (requestedDbName) connectOptions.dbName = requestedDbName;

  try {
    await mongoose.connect(uri, connectOptions);
    console.log(`[mongo] initial connection established (readyState=${mongoose.connection.readyState})`);
    return mongoose.connection;
  } catch (err) {
    console.error(`[mongo] initial connection failed (readyState=${mongoose.connection.readyState}): ${safeMongoError(err)}`);
    // Some DNS resolvers block SRV lookups. In that case, retry the original
    // Atlas seedlist, whose node names are already present in the configured URI.
    if (uri !== configuredUri && err?.code === 'ECONNREFUSED' && err?.syscall === 'querySrv') {
      console.warn('Atlas SRV DNS lookup was refused; retrying the configured seedlist URI.');
      try {
        await mongoose.connect(configuredUri, connectOptions);
        console.log(`[mongo] initial connection established using configured seedlist URI (readyState=${mongoose.connection.readyState})`);
        return mongoose.connection;
      } catch (fallbackError) {
        console.error(`[mongo] fallback seedlist connection failed (readyState=${mongoose.connection.readyState}): ${safeMongoError(fallbackError)}`);
        err = fallbackError;
      }
    }
    const tlsAlert = err?.cause?.code === 'ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR' || /SSL alert number 80/i.test(err?.message || '');
    const reason = err?.reason?.type ? ` Topology: ${err.reason.type}.` : '';
    const whitelistHint = /ReplicaSetNoPrimary|Could not connect to any servers/i.test(err?.message || '')
      ? ' Atlas usually reports this when your current IP is not allowed in Network Access, the cluster is paused, or credentials are wrong.'
      : '';
    const msg = tlsAlert
      ? `MongoDB TLS handshake failed.${reason} Check Atlas IP allowlist/cluster status and use the current mongodb+srv URI from Atlas.`
      : `MongoDB connection failed: ${err.message}${reason}${whitelistHint} Verify the Atlas cluster is running, your current public IP is allowed under Network Access, and the database user/password are valid.`;
    err.message = msg;
    throw err;
  }
}

module.exports = connectDB;
