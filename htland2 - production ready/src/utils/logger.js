const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const path = require('path');
const fs = require('fs');
const config = require('../config/env.config');

// ایجاد دایرکتوری logs اگر وجود ندارد
const logDir = path.resolve(__dirname, '..', config.logging.dir || 'logs');
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
  console.log(`📁 دایرکتوری لاگ‌ها ایجاد شد: ${logDir}`);
}

// ========================
// 🎨 فرمت‌های سفارشی
// ========================

// فرمت فارسی (برای کنسول)
const persianConsoleFormat = winston.format.printf(({ level, message, timestamp, ...metadata }) => {
  // آیکون‌های رنگی
  const icons = {
    error: '❌',
    warn: '⚠️',
    info: '📝',
    success: '✅',
    http: '🌐',
    verbose: '🔍',
    debug: '🐛',
    silly: '🎭'
  };
  
  // رنگی‌سازی ترمینال
  const colors = {
    error: '\x1b[31m', // قرمز
    warn: '\x1b[33m',  // زرد
    info: '\x1b[36m',  // آبی
    success: '\x1b[32m', // سبز
    reset: '\x1b[0m'
  };
  
  const icon = icons[level] || '📌';
  const color = colors[level] || colors.info;
  const reset = colors.reset;
  
  // ساخت خروجی فارسی
  let output = `${color}${icon} [${timestamp}] ${level.toUpperCase()}: ${reset}${message}`;
  
  // اضافه کردن metadata اگر وجود دارد
  if (Object.keys(metadata).length > 0) {
    // حذف فیلدهای حساس
    const safeMeta = { ...metadata };
    ['password', 'token', 'secret', 'authorization', 'creditCard'].forEach(field => {
      if (safeMeta[field]) safeMeta[field] = '***HIDDEN***';
    });
    
    output += `\n${color}📊 Metadata:${reset} ${JSON.stringify(safeMeta, null, 2)}`;
  }
  
  return output;
});

// فرمت JSON (برای فایل‌ها)
const jsonFormat = winston.format.combine(
  winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss.SSS'
  }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

// فرمت ساده (برای فایل‌های متنی)
const simpleFormat = winston.format.printf(({ level, message, timestamp, ...metadata }) => {
  let log = `[${timestamp}] ${level.toUpperCase()}: ${message}`;
  
  if (Object.keys(metadata).length > 0) {
    log += ` | ${JSON.stringify(metadata)}`;
  }
  
  return log;
});

// ========================
// 🚦 Transportها
// ========================

const transports = [];

// 1. کنسول (فقط در غیر production)
if (config.env !== 'production') {
  transports.push(
    new winston.transports.Console({
      level: config.logging.level || 'info',
      format: winston.format.combine(
        winston.format.timestamp({ format: 'HH:mm:ss' }),
        persianConsoleFormat
      ),
      handleExceptions: true,
      handleRejections: true
    })
  );
} else {
  // در production هم کنسول ولی بدون رنگ
  transports.push(
    new winston.transports.Console({
      level: 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        simpleFormat
      )
    })
  );
}

// 2. فایل روزانه (برای production)
if (config.env === 'production') {
  transports.push(
    new DailyRotateFile({
      filename: path.join(logDir, 'application-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: config.logging.maxSize || '20m',
      maxFiles: config.logging.maxFiles || '30d',
      level: config.logging.level || 'info',
      format: jsonFormat,
      auditFile: path.join(logDir, 'audit.json')
    })
  );
}

// 3. فایل خطاها (همیشه)
transports.push(
  new winston.transports.File({
    filename: path.join(logDir, 'errors.log'),
    level: 'error',
    maxsize: config.logging.maxSize || '10m',
    maxFiles: 30,
    format: jsonFormat,
    tailable: true
  })
);

// 4. فایل هشدارها
transports.push(
  new winston.transports.File({
    filename: path.join(logDir, 'warnings.log'),
    level: 'warn',
    maxsize: '5m',
    maxFiles: 10,
    format: simpleFormat
  })
);

// 5. فایل HTTP (درخواست‌ها)
if (config.logging.http === true) {
  transports.push(
    new winston.transports.File({
      filename: path.join(logDir, 'http.log'),
      level: 'http',
      maxsize: '20m',
      maxFiles: 10,
      format: jsonFormat
    })
  );
}

// ========================
// 🏗️ ایجاد Logger اصلی
// ========================

const logger = winston.createLogger({
  level: config.logging.level || 'info',
  format: jsonFormat,
  transports: transports,
  
  // مدیریت استثناها و rejectionها
  exceptionHandlers: [
    new winston.transports.File({
      filename: path.join(logDir, 'exceptions.log'),
      format: jsonFormat
    })
  ],
  rejectionHandlers: [
    new winston.transports.File({
      filename: path.join(logDir, 'rejections.log'),
      format: jsonFormat
    })
  ],
  
  // خروج از برنامه در صورت خطای فایل
  exitOnError: false,
  
  // متادیتای پیش‌فرض
  defaultMeta: {
    service: 'htland-wallet',
    environment: config.env,
    version: config.app?.version || '1.0.0',
    nodeVersion: process.version
  }
});

// ========================
// ✨ متدهای کمکی فارسی
// ========================

// متدهای فارسی شما (حفظ شده)
logger.persian = {
  info: (message, meta = {}) => {
    logger.info(`📝 ${message}`, meta);
  },
  
  error: (message, meta = {}) => {
    logger.error(`❌ ${message}`, meta);
  },
  
  warn: (message, meta = {}) => {
    logger.warn(`⚠️ ${message}`, meta);
  },
  
  success: (message, meta = {}) => {
    logger.info(`✅ ${message}`, meta);
  },
  
  // متدهای جدید
  debug: (message, meta = {}) => {
    logger.debug(`🔍 ${message}`, meta);
  },
  
  http: (message, meta = {}) => {
    logger.http(`🌐 ${message}`, meta);
  },
  
  // لاگ تراکنش مالی
  transaction: (type, amount, walletId, meta = {}) => {
    logger.info(`💰 تراکنش ${type}`, {
      ...meta,
      amount,
      walletId,
      type: 'TRANSACTION'
    });
  },
  
  // لاگ پرداخت
  payment: (status, amount, paymentId, meta = {}) => {
    const statusIcon = status === 'success' ? '✅' : '❌';
    logger.info(`${statusIcon} پرداخت ${status}`, {
      ...meta,
      amount,
      paymentId,
      type: 'PAYMENT',
      status
    });
  }
};

// ========================
// 🔄 متدهای ساده‌سازی شده
// ========================

// برای استفاده سریع
logger.i = logger.persian.info;
logger.e = logger.persian.error;
logger.w = logger.persian.warn;
logger.s = logger.persian.success;
logger.t = logger.persian.transaction;
logger.p = logger.persian.payment;

// ========================
// 🌐 استریم برای Morgan
// ========================

logger.stream = {
  write: (message) => {
    // حذف newline انتهایی
    const cleanMessage = message.trim();
    
    // تشخیص سطح لاگ بر اساس وضعیت
    if (cleanMessage.includes(' 500 ') || cleanMessage.includes(' 5')) {
      logger.error(cleanMessage);
    } else if (cleanMessage.includes(' 404 ') || cleanMessage.includes(' 4')) {
      logger.warn(cleanMessage);
    } else {
      logger.http(cleanMessage);
    }
  }
};

// ========================
// 📊 تابع گزارش وضعیت
// ========================

logger.status = () => {
  const levels = ['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly'];
  
  console.log('\n📊 ======== وضعیت Logger ========');
  console.log(`📍 مسیر لاگ‌ها: ${logDir}`);
  console.log(`🌍 محیط: ${config.env}`);
  console.log(`🎚️ سطح لاگ فعلی: ${logger.level}`);
  console.log('\n📈 سطوح فعال:');
  
  levels.forEach(level => {
    const isEnabled = logger.isLevelEnabled(level);
    console.log(`  ${isEnabled ? '✅' : '❌'} ${level}`);
  });
  
  console.log('\n💾 فایل‌های فعال:');
  logger.transports.forEach((transport, index) => {
    if (transport.filename) {
      console.log(`  ${index + 1}. ${path.basename(transport.filename)} (${transport.level})`);
    }
  });
  
  console.log('================================\n');
};

// ========================
// 🧹 تابع پاکسازی لاگ‌های قدیمی
// ========================

logger.cleanupOldLogs = (days = 30) => {
  try {
    const files = fs.readdirSync(logDir);
    const now = Date.now();
    const cutoff = days * 24 * 60 * 60 * 1000; // میلی‌ثانیه
    
    files.forEach(file => {
      const filePath = path.join(logDir, file);
      const stats = fs.statSync(filePath);
      
      if (now - stats.mtimeMs > cutoff) {
        fs.unlinkSync(filePath);
        logger.info(`🗑️ فایل قدیمی حذف شد: ${file}`);
      }
    });
  } catch (error) {
    logger.error(`خطا در پاکسازی لاگ‌ها: ${error.message}`);
  }
};

// ========================
// 🎯 Middleware برای Express
// ========================

logger.middleware = (req, res, next) => {
  const startTime = Date.now();
  const requestId = req.id || Date.now().toString(36) + Math.random().toString(36).substr(2);
  
  req.logger = logger;
  req.requestId = requestId;
  
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const logData = {
      requestId,
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      userAgent: req.get('user-agent'),
      ip: req.ip,
      userId: req.user?.id,
      contentLength: res.get('Content-Length') || 0
    };
    
    // لاگ بر اساس وضعیت
    if (res.statusCode >= 500) {
      logger.error('خطای سرور', logData);
    } else if (res.statusCode >= 400) {
      logger.warn('درخواست نامعتبر', logData);
    } else if (req.url.includes('/api/')) {
      logger.http('درخواست API', logData);
    }
  });
  
  next();
};

// ========================
// 🔧 تابع تنظیم سطح لاگ
// ========================

logger.setLevel = (level) => {
  const validLevels = ['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly'];
  
  if (!validLevels.includes(level)) {
    throw new Error(`سطح لاگ نامعتبر. مقادیر مجاز: ${validLevels.join(', ')}`);
  }
  
  logger.level = level;
  logger.transports.forEach(transport => {
    if (transport.level && transport.level !== 'error') {
      transport.level = level;
    }
  });
  
  logger.info(`🎚️ سطح لاگ تغییر کرد به: ${level}`);
  return level;
};

// لاگ شروع
logger.persian.success(`Logger راه‌اندازی شد. محیط: ${config.env}, سطح: ${logger.level}`);

module.exports = logger;
// به انتهای logger.js موجود اضافه کنید:

// ========================
// 🎯 Prometheus Metrics Integration
// ========================

const client = require('prom-client');

// ایجاد متریک‌های custom
const httpRequestCounter = new client.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'endpoint', 'status']
});

const errorCounter = new client.Counter({
  name: 'application_errors_total',
  help: 'Total application errors',
  labelNames: ['type', 'endpoint']
});

const responseTimeHistogram = new client.Histogram({
  name: 'http_response_time_seconds',
  help: 'HTTP response time in seconds',
  labelNames: ['method', 'endpoint'],
  buckets: [0.1, 0.5, 1, 2, 5]
});

// اضافه کردن متدهای متریک
logger.metrics = {
  recordRequest: (method, endpoint, status, duration) => {
    httpRequestCounter.labels(method, endpoint, status.toString()).inc();
    responseTimeHistogram.labels(method, endpoint).observe(duration);
  },

  recordError: (type, endpoint) => {
    errorCounter.labels(type, endpoint).inc();
  },

  getMetrics: async () => {
    return await client.register.metrics();
  }
};

// ========================
// 📊 Business Metrics
// ========================

const transactionCounter = new client.Counter({
  name: 'wallet_transactions_total',
  help: 'Total wallet transactions',
  labelNames: ['type', 'status']
});

const userCounter = new client.Counter({
  name: 'user_actions_total',
  help: 'Total user actions',
  labelNames: ['action', 'status']
});

logger.business = {
  recordTransaction: (type, status) => {
    transactionCounter.labels(type, status).inc();
  },

  recordUserAction: (action, status) => {
    userCounter.labels(action, status).inc();
  }
};

// ========================
// 🔍 Debug Mode برای Development
// ========================

logger.enableDebug = () => {
  logger.level = 'debug';
  logger.transports.forEach(transport => {
    if (transport.level && transport.level !== 'error') {
      transport.level = 'debug';
    }
  });
  logger.persian.info('Debug mode enabled');
};

logger.disableDebug = () => {
  logger.level = config.logging.level || 'info';
  logger.transports.forEach(transport => {
    if (transport.level && transport.level !== 'error') {
      transport.level = config.logging.level || 'info';
    }
  });
  logger.persian.info('Debug mode disabled');
};

// ========================
// 🧪 Test Mode
// ========================

if (config.env === 'test') {
  // در محیط تست، لاگ فقط به فایل برود
  logger.transports = logger.transports.filter(
    transport => !(transport instanceof winston.transports.Console)
  );
}

// لاگ شروع
logger.persian.success(`Logger راه‌اندازی شد. محیط: ${config.env}, سطح: ${logger.level}`);

module.exports = logger;// utils/logger.js - نسخه تولید
const winston = require('winston');
const { format } = winston;
const DailyRotateFile = require('winston-daily-rotate-file');
const path = require('path');
const config = require('../config/env.config');

class ProductionLogger {
  constructor() {
    this.logDir = path.join(__dirname, '..', 'logs');
    this.initializeTransports();
    this.logger = this.createLogger();
  }

  initializeTransports() {
    this.transports = [
      // Console transport با فرمت JSON در production
      new winston.transports.Console({
        level: config.env === 'production' ? 'info' : 'debug',
        format: format.combine(
          format.timestamp(),
          format.json()
        ),
        handleExceptions: true,
        handleRejections: true
      }),

      // فایل روزانه برای همه لاگ‌ها
      new DailyRotateFile({
        filename: path.join(this.logDir, 'application-%DATE%.log'),
        datePattern: 'YYYY-MM-DD',
        maxSize: '20m',
        maxFiles: '30d',
        level: 'info',
        format: format.combine(
          format.timestamp(),
          format.json()
        )
      }),

      // فایل جداگانه برای خطاها
      new DailyRotateFile({
        filename: path.join(this.logDir, 'error-%DATE%.log'),
        datePattern: 'YYYY-MM-DD',
        maxSize: '10m',
        maxFiles: '90d',
        level: 'error',
        format: format.combine(
          format.timestamp(),
          format.json()
        )
      }),

      // فایل برای درخواست‌های HTTP
      new DailyRotateFile({
        filename: path.join(this.logDir, 'http-%DATE%.log'),
        datePattern: 'YYYY-MM-DD',
        maxSize: '50m',
        maxFiles: '7d',
        level: 'http',
        format: format.combine(
          format.timestamp(),
          format.json()
        )
      })
    ];
  }

  createLogger() {
    const logger = winston.createLogger({
      level: config.env === 'production' ? 'info' : 'debug',
      format: format.combine(
        format.timestamp({
          format: 'YYYY-MM-DD HH:mm:ss.SSS'
        }),
        format.errors({ stack: true }),
        format.metadata({ fillExcept: ['message', 'level', 'timestamp', 'label'] })
      ),
      defaultMeta: {
        service: 'htland-api',
        env: config.env,
        version: config.app?.version || '1.0.0'
      },
      transports: this.transports,
      exceptionHandlers: [
        new winston.transports.File({
          filename: path.join(this.logDir, 'exceptions.log')
        })
      ],
      rejectionHandlers: [
        new winston.transports.File({
          filename: path.join(this.logDir, 'rejections.log')
        })
      ],
      exitOnError: false
    });

    // اضافه کردن متدهای فارسی
    this.addPersianMethods(logger);
    
    return logger;
  }

  addPersianMethods(logger) {
    logger.persian = {
      transaction: (type, amount, userId, meta = {}) => {
        logger.info(`💰 تراکنش ${type}`, {
          ...meta,
          type: 'TRANSACTION',
          transactionType: type,
          amount,
          userId
        });
      },

      auth: (action, userId, meta = {}) => {
        logger.info(`🔐 ${action}`, {
          ...meta,
          type: 'AUTH',
          action,
          userId
        });
      },

      payment: (status, amount, paymentId, meta = {}) => {
        logger.info(`💳 پرداخت ${status}`, {
          ...meta,
          type: 'PAYMENT',
          status,
          amount,
          paymentId
        });
      }
    };

    // متدهای سریع
    logger.t = logger.persian.transaction;
    logger.a = logger.persian.auth;
    logger.p = logger.persian.payment;
  }

  // Middleware برای Express
  middleware() {
    return (req, res, next) => {
      const startTime = Date.now();
      const requestId = req.id || Date.now().toString(36);
      
      req.logger = this.logger;
      req.requestId = requestId;

      res.on('finish', () => {
        const duration = Date.now() - startTime;
        
        const logData = {
          requestId,
          method: req.method,
          url: req.url,
          statusCode: res.statusCode,
          duration,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          userId: req.user?.id,
          contentLength: res.get('content-length') || 0
        };

        // لاگ بر اساس status code
        if (res.statusCode >= 500) {
          this.logger.error('Server Error', logData);
        } else if (res.statusCode >= 400) {
          this.logger.warn('Client Error', logData);
        } else {
          this.logger.http('Request', logData);
        }
      });

      next();
    };
  }

  // گزارش وضعیت
  status() {
    const levels = ['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly'];
    
    console.log('\n📊 Logger Status:');
    console.log(`Environment: ${config.env}`);
    console.log(`Level: ${this.logger.level}`);
    console.log(`Transports: ${this.transports.length}`);
    
    levels.forEach(level => {
      console.log(`  ${this.logger.isLevelEnabled(level) ? '✅' : '❌'} ${level}`);
    });
  }
}

// Singleton instance
module.exports = new ProductionLogger().logger;