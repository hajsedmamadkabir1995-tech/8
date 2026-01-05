const Joi = require('joi');
const logger = require('../utils/logger');

// شماتای اعتبارسنجی متغیرهای محیطی
const envVarsSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test', 'staging')
    .default('development'),
  
  PORT: Joi.number()
    .port()
    .default(3000),
  
  MONGODB_URI: Joi.string()
    .uri({ scheme: ['mongodb', 'mongodb+srv'] })
    .required(),
  
  JWT_SECRET: Joi.string()
    .min(32)
    .required(),
  
  ENCRYPTION_KEY: Joi.string()
    .length(32)
    .required(),
  
  ZARINPAL_MERCHANT_ID: Joi.string()
    .guid({ version: ['uuidv4'] })
    .required(),
  
  ZARINPAL_CALLBACK_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .required(),
}).unknown();

// اعتبارسنجی
const { value: envVars, error } = envVarsSchema.validate(process.env);

if (error) {
  const errorMessages = error.details.map(detail => ({
    field: detail.context.label,
    message: detail.message.replace(/(password|secret|key)/gi, '***')
  }));

  logger.error('Config validation error:', {
    errors: errorMessages
  });

  throw new Error(`خطا در پیکربندی: ${errorMessages.map(e => e.message).join(', ')}`);
}

// پیکربندی نهایی
const config = {
  env: envVars.NODE_ENV,
  port: envVars.PORT,
  appUrl: process.env.APP_URL || `http://localhost:${envVars.PORT}`,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:8080',
  
  mongoose: {
    url: envVars.MONGODB_URI,
    options: {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    }
  },
  
  jwt: {
    secret: envVars.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  },
  
  zarinpal: {
    merchantId: envVars.ZARINPAL_MERCHANT_ID,
    sandbox: process.env.ZARINPAL_SANDBOX === 'true',
    callbackUrl: envVars.ZARINPAL_CALLBACK_URL,
    webhookSecret: process.env.ZARINPAL_WEBHOOK_SECRET || 'default-webhook-secret'
  },
  
  encryption: {
    key: envVars.ENCRYPTION_KEY,
    algorithm: 'aes-256-gcm'
  },
  
  financial: {
    taxRate: (process.env.IRAN_TAX_RATE || 9) / 100,
    maxTransactionAmount: parseInt(process.env.MAX_TRANSACTION_AMOUNT) || 50000000,
    currency: 'IRR',
    currencySymbol: 'تومان'
  }
};

// لاگ پیکربندی (بدون اطلاعات حساس)
logger.info('✅ Configuration loaded successfully', {
  environment: config.env,
  port: config.port,
  database: '***',
  securityLevel: config.env === 'production' ? 'high' : 'development'
});

module.exports = config;
// به config/env.config.js اضافه کنید:
mongoose: {
  url: envVars.MONGODB_URI,
  options: {
    autoIndex: envVars.NODE_ENV !== 'production',
    maxPoolSize: 50,
    minPoolSize: 5,
    connectTimeoutMS: 30000,
    socketTimeoutMS: 45000,
    family: 4
  }
}
// اضافه کردن این configها:
app: {
  name: process.env.APP_NAME || 'HTLand',
  version: process.env.APP_VERSION || require('../package.json').version
},

cors: {
  allowedOrigins: envVars.ALLOWED_ORIGINS ? 
    envVars.ALLOWED_ORIGINS.split(',').map(o => o.trim()) : 
    ['http://localhost:3000', 'http://localhost:8080'],
  credentials: envVars.CORS_CREDENTIALS === 'true'
},

rateLimit: {
  windowMs: parseInt(envVars.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  maxRequests: parseInt(envVars.RATE_LIMIT_MAX_REQUESTS) || 100
}
// config/env.config.js
require('dotenv').config();

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT) || 3000,
  
  app: {
    name: process.env.APP_NAME || 'HTLand',
    version: process.env.APP_VERSION || '1.0.0'
  },
  
  mongoose: {
    url: process.env.MONGODB_URI,
    options: {
      autoIndex: process.env.NODE_ENV !== 'production',
      maxPoolSize: 50,
      minPoolSize: 5,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      serverSelectionTimeoutMS: 10000
    }
  },
  
  cors: {
    allowedOrigins: process.env.ALLOWED_ORIGINS 
      ? process.env.ALLOWED_ORIGINS.split(',')
      : process.env.NODE_ENV === 'production' 
        ? []
        : ['http://localhost:3000', 'http://localhost:8080']
  },
  
  rateLimit: {
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100
  },
  
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRE || '7d'
  },
  
  encryption: {
    key: process.env.ENCRYPTION_KEY
  },
  
  file: {
    uploadPath: process.env.UPLOAD_PATH || 'uploads'
  },
  
  // Optional services - only if enabled
  cloudinary: process.env.ENABLE_CLOUDINARY === 'true' ? {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET
  } : null,
  
  cdn: process.env.ENABLE_CDN === 'true' ? {
    baseUrl: process.env.CDN_BASE_URL
  } : null
};

// Production validation
if (config.env === 'production') {
  const required = ['MONGODB_URI', 'JWT_SECRET', 'ENCRYPTION_KEY'];
  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    console.error('❌ خطا: متغیرهای محیطی ضروری در production وجود ندارند:', missing.join(', '));
    console.error('💡 لطفاً فایل .env یا تنظیمات سرور را بررسی کنید.');
    process.exit(1);
  }
  
  if (config.cors.allowedOrigins.length === 0) {
    console.warn('⚠️  هشدار: ALLOWED_ORIGINS در production خالی است! این ریسک امنیتی دارد.');
  }
}

module.exports = config;
