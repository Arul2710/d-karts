const path = require('path');
const dotenv = require('dotenv');

// Load backend/.env for local/dev setups without overriding platform-provided env vars.
dotenv.config({ path: path.resolve(__dirname, '..', '.env'), override: false });

function parseTrustProxy(value, nodeEnv) {
  if (value === undefined || value === '') return nodeEnv === 'production' ? 1 : false;
  if (value === 'true') return true;
  if (value === 'false') return false;
  const n = Number(value);
  return Number.isFinite(n) ? n : value;
}

const nodeEnv = process.env.NODE_ENV || 'development';
const env = {
  nodeEnv,
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((url) => url.trim()).filter(Boolean),
  mongoUri: process.env.MONGODB_URI || '',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev_access_secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret',
  jwtAccessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
  jwtRefreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : nodeEnv === 'production',
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY, nodeEnv),
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  googleCallbackUrl: process.env.GOOGLE_CALLBACK_URL || '',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  fromEmail: process.env.FROM_EMAIL || 'care@dksgifts.com',
};

env.validate = () => {
  if (!env.mongoUri) throw new Error('MONGODB_URI is required');

  if (env.nodeEnv !== 'production') {
    if (env.nodeEnv !== 'development' && env.nodeEnv !== 'test') {
      throw new Error('NODE_ENV must be "production", "development", or "test"');
    }
    return;
  }

  const weakSecrets = ['dev_access_secret', 'dev_refresh_secret'];
  if ([env.jwtAccessSecret, env.jwtRefreshSecret].some((secret) => !secret || secret.length < 32 || weakSecrets.includes(secret)) || env.jwtAccessSecret === env.jwtRefreshSecret) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct, randomly generated values of at least 32 characters');
  }
  if (!env.cookieSecure) throw new Error('COOKIE_SECURE must be enabled in production');
  for (const origin of env.clientUrls) {
    if (new URL(origin).protocol !== 'https:') throw new Error('CLIENT_URL origins must use HTTPS in production');
  }
};

module.exports = env;
