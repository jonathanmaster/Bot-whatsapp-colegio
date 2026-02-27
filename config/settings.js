'use strict';

require('dotenv').config();

const settings = {
  // ── WhatsApp / Twilio ───────────────────────────────────────────
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID,
    authToken:  process.env.TWILIO_AUTH_TOKEN,
    from:       process.env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886',
  },

  // ── OVY Portal ─────────────────────────────────────────────────
  ovy: {
    baseUrl:   process.env.OVY_BASE_URL || 'https://colpadrerafaelgarciaherreros.edu.co/ovy',
    loginPath: '/login',
    timeout:   15000,  // ms — waitForSelector timeout
  },

  // ── Upstash Redis ───────────────────────────────────────────────
  redis: {
    url:   process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  },

  // ── Groq / LLaMA ───────────────────────────────────────────────
  groq: {
    apiKey: process.env.GROQ_API_KEY,
    model:  'llama-3.3-70b-versatile',  // Modelo actual en Groq (2026)
    // Cache NLP responses in Redis for this many seconds (reduce API calls)
    cacheTtl: 300,
  },

  // ── Seguridad / Sesión ─────────────────────────────────────────
  security: {
    sessionSecret: process.env.SESSION_SECRET || 'INSECURE_DEFAULT_CHANGE_ME',
    sessionTtlHours: parseInt(process.env.SESSION_TTL_HOURS, 10) || 8,
  },

  // ── Rate Limiting ───────────────────────────────────────────────
  rateLimit: {
    ovyPerMinute: parseInt(process.env.OVY_RATE_LIMIT_PER_MIN, 10) || 5,
  },

  // ── App ─────────────────────────────────────────────────────────
  port:     parseInt(process.env.PORT, 10) || 3000,
  nodeEnv:  process.env.NODE_ENV || 'development',
  isDev:    process.env.NODE_ENV !== 'production',
};

// Warn about missing critical environment variables
const required = [
  ['TWILIO_ACCOUNT_SID',      settings.twilio.accountSid],
  ['TWILIO_AUTH_TOKEN',       settings.twilio.authToken],
  ['UPSTASH_REDIS_REST_URL',  settings.redis.url],
  ['UPSTASH_REDIS_REST_TOKEN',settings.redis.token],
  ['GROQ_API_KEY',            settings.groq.apiKey],
  ['SESSION_SECRET',          settings.security.sessionSecret],
];

for (const [name, value] of required) {
  if (!value || value.startsWith('INSECURE')) {
    console.warn(`⚠️  Variable de entorno no configurada: ${name}`);
  }
}

module.exports = settings;
