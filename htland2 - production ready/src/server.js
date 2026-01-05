const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const path = require('path');
const config = require('./config/env.config');
const { errorHandler, notFoundHandler } = require('./middlewares/error.middleware');

const app = express();

// ========================
// SECURITY MIDDLEWARES
// ========================

// Security headers (default settings for production)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"]
    }
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  }
}));

// CORS with strict configuration
const corsOptions = {
  origin: (origin, callback) => {
    const allowedOrigins = config.cors.allowedOrigins;
    
    // Allow requests with no origin (mobile apps, curl, etc.) in non-production
    if (!origin && config.env !== 'production') {
      return callback(null, true);
    }
    
    // Block requests with no origin in production
    if (!origin && config.env === 'production') {
      return callback(new Error('CORS policy requires origin'), false);
    }
    
    // Allow if origin is in allowed list
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    
    callback(new Error(`Origin ${origin} not allowed by CORS`), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  maxAge: 86400
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Rate limiting (production-safe, no complex dependencies)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: config.rateLimit.maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Too many requests, please try again later.'
  },
  skip: (req) => {
    // Skip for health checks
    return req.path === '/health' || 
           req.path === '/favicon.ico';
  },
  keyGenerator: (req) => {
    // Use X-Forwarded-For header in production (behind proxy)
    return config.env === 'production' 
      ? req.headers['x-forwarded-for'] || req.ip
      : req.ip;
  }
});

app.use('/api/', limiter);

// ========================
// BASIC MIDDLEWARES
// ========================

// Compression (skip for health checks)
app.use(compression({
  threshold: 1024,
  filter: (req, res) => {
    if (req.headers['x-no-compression']) return false;
    if (req.path === '/health') return false;
    return compression.filter(req, res);
  }
}));

// Request logging (morgan in production format)
if (config.env !== 'test') {
  app.use(morgan(config.env === 'production' ? 'combined' : 'dev'));
}

// Request ID for tracing
app.use((req, res, next) => {
  req.id = req.headers['x-request-id'] || 
           Date.now().toString(36) + Math.random().toString(36).substr(2);
  res.setHeader('X-Request-ID', req.id);
  next();
});

// Body parsing with limits
app.use(express.json({
  limit: '10mb',
  verify: (req, res, buf) => {
    try {
      // Validate JSON is parseable
      if (buf && buf.length) JSON.parse(buf.toString());
      req.rawBody = buf; // Keep for webhook verification if needed
    } catch (e) {
      throw new Error('Invalid JSON payload');
    }
  }
}));

app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ========================
// ROUTES
// ========================

// Lightweight health check
app.get('/health', (req, res) => {
  const dbState = req.app.get('dbState') || 'disconnected';
  
  res.json({
    status: dbState === 'connected' ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: dbState,
    service: config.app.name,
    version: config.app.version
  });
});

// API Documentation endpoint
app.get('/api/docs', (req, res) => {
  res.json({
    service: config.app.name,
    version: config.app.version,
    environment: config.env,
    endpoints: [
      { path: '/health', method: 'GET', description: 'Service health check' },
      { path: '/api/v1/auth/*', method: 'POST', description: 'Authentication endpoints' },
      { path: '/api/v1/wallet/*', method: 'GET,POST,PUT', description: 'Wallet management' }
    ],
    documentation: `${req.protocol}://${req.get('host')}/api-docs`
  });
});

// Mount API routes (assuming routes/index.js exports a router)
const apiRouter = require('./routes');
app.use('/api/v1', apiRouter);

// Static files (production caching)
if (config.file?.uploadPath) {
  app.use('/uploads', express.static(path.resolve(config.file.uploadPath), {
    maxAge: config.env === 'production' ? '1y' : '0',
    setHeaders: (res, filePath) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      
      // Prevent execution of uploaded files
      const executable = /\.(php|exe|sh|bat|cmd|ps1)$/i;
      if (filePath.match(executable)) {
        res.setHeader('Content-Type', 'text/plain');
      }
    }
  }));
}

// 404 handler
app.use(notFoundHandler);

// Global error handler (MUST be last)
app.use(errorHandler);

module.exports = app;