'use strict';

/**
 * session.manager.js
 * Guarda y restaura el estado de sesión de Playwright en Upstash Redis.
 * Las sesiones se encriptan con AES antes de almacenarse.
 * TTL: configurable (por defecto 8 horas).
 */

const { Redis } = require('@upstash/redis');
const CryptoJS  = require('crypto-js');
const settings  = require('../../config/settings');

const redis = new Redis({
  url:   settings.redis.url,
  token: settings.redis.token,
});

const SESSION_TTL_SECONDS = settings.security.sessionTtlHours * 3600;
const SECRET              = settings.security.sessionSecret;

// ── Key helpers ──────────────────────────────────────────────────────────────

/** Redis key para el estado de sesión de Playwright de un número WhatsApp */
const sessionKey = (whatsappNumber) => `session:playwright:${whatsappNumber}`;

/** Redis key para el estado de la conversación (máquina de estados) */
const stateKey = (whatsappNumber) => `state:conv:${whatsappNumber}`;

/** Redis key para rate limiting de consultas a OVY */
const rateLimitKey = (whatsappNumber) => `ratelimit:ovy:${whatsappNumber}`;

/** Redis key para caché de respuestas NLP */
const nlpCacheKey = (hash) => `nlp:cache:${hash}`;

// ── Encriptación ─────────────────────────────────────────────────────────────

function encrypt(text) {
  return CryptoJS.AES.encrypt(text, SECRET).toString();
}

function decrypt(cipherText) {
  const bytes = CryptoJS.AES.decrypt(cipherText, SECRET);
  return bytes.toString(CryptoJS.enc.Utf8);
}

// ── Sesión de Playwright ─────────────────────────────────────────────────────

/**
 * Guarda el storageState de Playwright encriptado en Redis.
 * @param {string} whatsappNumber  Número con prefijo "whatsapp:+57..."
 * @param {object} storageState    Resultado de context.storageState()
 */
async function saveSession(whatsappNumber, storageState) {
  const json       = JSON.stringify(storageState);
  const encrypted  = encrypt(json);
  const key        = sessionKey(whatsappNumber);

  await redis.set(key, encrypted, { ex: SESSION_TTL_SECONDS });
  console.log(`[SessionManager] Sesión guardada para ${whatsappNumber} — TTL ${SESSION_TTL_SECONDS}s`);
}

/**
 * Restaura el storageState de Playwright desde Redis.
 * @param {string} whatsappNumber
 * @returns {object|null}  storageState desencriptado, o null si no existe/expiró
 */
async function loadSession(whatsappNumber) {
  const key       = sessionKey(whatsappNumber);
  const encrypted = await redis.get(key);

  if (!encrypted) return null;

  try {
    const json = decrypt(encrypted);
    return JSON.parse(json);
  } catch (err) {
    console.error(`[SessionManager] Error al desencriptar sesión de ${whatsappNumber}:`, err.message);
    return null;
  }
}

/**
 * Elimina la sesión de un estudiante (logout o re-autenticación).
 */
async function deleteSession(whatsappNumber) {
  await redis.del(sessionKey(whatsappNumber));
  console.log(`[SessionManager] Sesión eliminada para ${whatsappNumber}`);
}

/**
 * Renueva el TTL de una sesión activa sin modificar su contenido.
 */
async function refreshSession(whatsappNumber) {
  await redis.expire(sessionKey(whatsappNumber), SESSION_TTL_SECONDS);
}

// ── Estado de conversación ───────────────────────────────────────────────────

/**
 * Obtiene el estado de conversación de un número WhatsApp.
 * @returns {object} Objeto de estado ({ status, tempUsername, ... }) o estado inicial
 */
async function getConversationState(whatsappNumber) {
  const raw = await redis.get(stateKey(whatsappNumber));
  if (!raw) {
    return { status: 'NUEVO' };
  }
  return typeof raw === 'string' ? JSON.parse(raw) : raw;
}

/**
 * Actualiza el estado de conversación (merge parcial).
 * @param {string} whatsappNumber
 * @param {object} updates  Campos a actualizar
 */
async function setConversationState(whatsappNumber, updates) {
  const current = await getConversationState(whatsappNumber);
  const next    = { ...current, ...updates, updatedAt: Date.now() };
  // Estado de conversación persiste 24h (más que la sesión OVY)
  await redis.set(stateKey(whatsappNumber), JSON.stringify(next), { ex: 86400 });
}

/**
 * Limpia completamente el estado de conversación (reset).
 */
async function clearConversationState(whatsappNumber) {
  await redis.del(stateKey(whatsappNumber));
}

// ── Rate Limiting ────────────────────────────────────────────────────────────

/**
 * Verifica y consume un slot de rate limit para consultas a OVY.
 * @returns {boolean}  true si la consulta está permitida, false si excede el límite
 */
async function checkRateLimit(whatsappNumber) {
  const key   = rateLimitKey(whatsappNumber);
  const limit = settings.rateLimit.ovyPerMinute;

  const current = await redis.get(key);
  const count   = current ? parseInt(current, 10) : 0;

  if (count >= limit) return false;

  if (count === 0) {
    await redis.set(key, '1', { ex: 60 });
  } else {
    await redis.incr(key);
  }
  return true;
}

// ── Caché NLP ────────────────────────────────────────────────────────────────

async function getNlpCache(hash) {
  const cached = await redis.get(nlpCacheKey(hash));
  return cached ? (typeof cached === 'string' ? JSON.parse(cached) : cached) : null;
}

async function setNlpCache(hash, result) {
  await redis.set(nlpCacheKey(hash), JSON.stringify(result), { ex: settings.groq.cacheTtl });
}

// ── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
  saveSession,
  loadSession,
  deleteSession,
  refreshSession,
  getConversationState,
  setConversationState,
  clearConversationState,
  checkRateLimit,
  getNlpCache,
  setNlpCache,
};
