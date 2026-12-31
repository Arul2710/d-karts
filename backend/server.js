const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const fs = require('fs');
const env = require('./config/env');
const connectDB = require('./config/db');
const User = require('./models/User');
const socketUtil = require('./utils/socket');
const { startJobWorker } = require('./utils/jobQueue');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const cartRoutes = require('./routes/cartRoutes');
const wishlistRoutes = require('./routes/wishlistRoutes');
const addressRoutes = require('./routes/addressRoutes');
const checkoutRoutes = require('./routes/checkoutRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const orderRoutes = require('./routes/orderRoutes');
const adminRoutes = require('./routes/adminRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const engagementRoutes = require('./routes/engagementRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const galleryRoutes = require('./routes/galleryRoutes');
const bulkOrderRoutes = require('./routes/bulkOrderRoutes');
const deliveryRoutes = require('./routes/deliveryRoutes');
const path = require('path');


const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.trustProxy);
app.use(helmet({ crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' } }));
app.use(cors({ origin: env.clientUrls, credentials: true, methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'], allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'] }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: 'draft-8', legacyHeaders: false, message: { success: false, message: 'Too many requests. Please try again later.' } }));
app.use(express.json({ limit: '1mb', verify: (req, res, buf) => { if (req.originalUrl === '/api/payments/razorpay/webhook') req.rawBody = buf.toString(); } }));
app.use(express.urlencoded({ extended: true, limit: '100kb', parameterLimit: 100 }));
app.use(cookieParser());
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { dotfiles: 'deny', index: false, maxAge: '7d', immutable: true }));
app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));

let dbReady = false;
let dbInitError = null;
let initPromise = null;
let runtimeInitialized = false;
let httpServer = null;
let ioInstance = null;

function dbReadyState() {
  return mongoose.connection.readyState;
}

function isPublicReadinessPath(req) {
  const pathName = req.path || req.originalUrl || '';
  return req.method === 'GET' && (pathName === '/' || pathName === '/api/health');
}

app.use((req, res, next) => {
  if (isPublicReadinessPath(req)) return next();
  if (dbReady && dbReadyState() === 1) return next();
  const status = dbInitError ? 503 : 503;
  return res.status(status).json({
    success: false,
    message: dbInitError
      ? 'Service temporarily unavailable: database connection failed.'
      : 'Service temporarily unavailable: database is not ready.',
  });
});

app.get('/', (req, res) => res.json({ success: true, message: 'DKS Gifts API', health: '/api/health' }));
app.get('/api/health', (req, res) => {
  const readyState = dbReadyState();
  const ready = dbReady && readyState === 1;
  res.status(ready ? 200 : 503).json({
    success: ready,
    message: ready ? 'DKS Gifts API running' : 'DKS Gifts API starting or database unavailable',
    db: { connected: ready, readyState },
  });
});
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/addresses', addressRoutes);
app.use('/api/checkout', checkoutRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/engagement', engagementRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/bulk-orders', bulkOrderRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/admin', adminRoutes);

const frontendDist = path.resolve(__dirname, '../frontend/dist');
if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
  app.use(express.static(frontendDist, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api(?:\/|$)|\/uploads(?:\/|$)).*/, (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

function parseCookies(cookieHeader = '') {
  return Object.fromEntries(String(cookieHeader || '').split(';').map((c) => {
    const i = c.indexOf('=');
    if (i < 0) return null;
    return [decodeURIComponent(c.slice(0, i).trim()), decodeURIComponent(c.slice(i + 1).trim())];
  }).filter(Boolean));
}

function createSocketServer(server) {
  const io = new Server(server, { cors: { origin: env.clientUrls, credentials: true, methods: ['GET', 'POST'] } });
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie || '');
      const token = cookies.accessToken;
      if (!token) return next(new Error('Authentication required'));
      const payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: ['HS256'] });
      const user = await User.findById(payload.sub).select('_id role isBlocked');
      if (!user || user.isBlocked) return next(new Error('Invalid account'));
      socket.data.user = { _id: String(user._id), role: user.role };
      next();
    } catch (e) { next(new Error('Authentication failed')); }
  });
  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user._id}`);
    if (user.role === 'admin') socket.join('admins');
  });
  socketUtil.init(io);
  app.set('io', io);
  return io;
}

function initRuntime() {
  if (runtimeInitialized) return;
  startJobWorker();
  runtimeInitialized = true;
}

async function initApp() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    env.validate();
    console.log(`[startup] initializing backend (nodeEnv=${env.nodeEnv}, port=${env.port}, dbReadyState=${dbReadyState()})`);
    await connectDB();
    dbReady = true;
    dbInitError = null;
    initRuntime();
    console.log(`[startup] backend initialization complete (dbReadyState=${dbReadyState()})`);
    return app;
  })().catch((err) => {
    dbInitError = err;
    dbReady = false;
    console.error('[startup] backend initialization failed:', err?.message || err);
    throw err;
  });
  return initPromise;
}

function listen() {
  if (httpServer) return httpServer;
  httpServer = http.createServer(app);
  ioInstance = createSocketServer(httpServer);
  httpServer.listen(env.port, () => console.log(`API listening on port ${env.port}`));
  return httpServer;
}

// Hostinger/Passenger-style loaders require this file as a module (require.main !== module).
// Start DB/runtime initialization in that mode too, but never open an HTTP listener here.
const bootPromise = initApp();
bootPromise.catch(() => {
  // Error already logged; keep process alive so the platform receives 503 readiness responses
  // instead of crashing into opaque startup failures.
});

if (require.main === module) {
  bootPromise
    .then(() => listen())
    .catch((err) => {
      console.error('Failed to start server', err?.message || err);
      process.exit(1);
    });
}

module.exports = app;
module.exports.initApp = initApp;
module.exports.bootPromise = bootPromise;
