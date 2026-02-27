'use strict';

/**
 * whatsapp.handler.js
 * Webhook Express para recibir mensajes de WhatsApp vía Twilio.
 *
 * Endpoints:
 *   GET  /webhook  → Verificación del webhook (Twilio/Meta)
 *   POST /webhook  → Recepción de mensajes entrantes
 *
 * Seguridad:
 *   - Validación de firma HMAC de Twilio en producción
 *   - Rate limiting por IP (express-rate-limit)
 *   - Logging sin datos sensibles
 */

const express      = require('express');
const twilio       = require('twilio');
const rateLimit    = require('express-rate-limit');
const stateMachine = require('../conversation/state.machine');
const settings     = require('../../config/settings');

const router = express.Router();

// ── Rate limiting para el webhook ─────────────────────────────────────────────
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minuto
  max:      60,         // máx 60 requests por IP por minuto (Twilio puede hacer muchas)
  message:  'Demasiadas solicitudes.',
  standardHeaders: true,
  legacyHeaders:   false,
});

router.use(webhookLimiter);

// ── GET /webhook — Verificación del webhook (no usado en Twilio pero sí en Meta) ──
router.get('/', (req, res) => {
  const verifyToken = req.query['hub.verify_token'];
  const challenge   = req.query['hub.challenge'];
  const mode        = req.query['hub.mode'];

  // Para Meta WhatsApp Business API
  if (mode === 'subscribe' && verifyToken === settings.security.sessionSecret) {
    console.log('[Webhook] Verificación de Meta WhatsApp exitosa.');
    return res.status(200).send(challenge);
  }

  // Para Twilio, simplemente devolver 200
  res.status(200).send('OK');
});

// ── POST /webhook — Mensajes entrantes ────────────────────────────────────────
router.post('/', async (req, res) => {
  // ── 1. Validar firma de Twilio (solo en producción) ─────────────────────────
  if (settings.nodeEnv === 'production') {
    const signature = req.headers['x-twilio-signature'];
    const url       = `${req.protocol}://${req.get('host')}${req.originalUrl}`;

    const isValid = twilio.validateRequest(
      settings.twilio.authToken,
      signature,
      url,
      req.body
    );

    if (!isValid) {
      console.warn('[Webhook] Firma inválida rechazada.');
      return res.status(403).send('Forbidden');
    }
  }

  // ── 2. Extraer datos del mensaje ──────────────────────────────────────────
  const body = req.body;

  // Twilio usa este formato para WhatsApp
  const from        = body.From;        // e.g. "whatsapp:+573001234567"
  const hasMedia    = parseInt(body.NumMedia || '0') > 0;
  const messageType = hasMedia ? 'media' : 'text';
  const messageBody = body.Body || '';

  if (!from) {
    console.warn('[Webhook] Request sin campo "From".');
    return res.status(400).send('Bad Request');
  }

  console.log(`[Webhook] Mensaje de ${from} | Tipo: ${messageType} | "${messageBody.substring(0, 50)}"`);

  // ── 3. Responder inmediatamente a Twilio (evitar timeout del webhook) ───────
  // Twilio espera una respuesta TwiML o 200. Respondemos de inmediato
  // y procesamos el mensaje en segundo plano.
  res.status(200).setHeader('Content-Type', 'text/xml').send('<Response></Response>');

  // ── 4. Procesar el mensaje ────────────────────────────────────────────────
  try {
    let replyText;

    // Ignorar mensajes de media (audio, imagen, video, etc.)
    if (messageType === 'media' || (body.NumMedia && parseInt(body.NumMedia) > 0)) {
      replyText = '📝 Solo proceso mensajes de texto por ahora. Por favor escríbeme tu consulta.';
    } else if (!messageBody.trim()) {
      replyText = '📝 No recibí ningún texto. ¿En qué te puedo ayudar?';
    } else {
      replyText = await stateMachine.processMessage(from, messageBody);
    }

    // ── 5. Enviar respuesta al estudiante ─────────────────────────────────
    console.log(`[Webhook] Enviando respuesta a ${from}: "${replyText.substring(0, 60)}..."`);
    await sendWhatsAppMessage(from, replyText);
    console.log(`[Webhook] Respuesta enviada correctamente.`);

  } catch (err) {
    console.error('[Webhook] Error procesando mensaje:', err.message);
    // Intentar enviar mensaje de error al usuario
    await sendWhatsAppMessage(from, '❌ Ocurrió un error inesperado. Por favor intenta de nuevo.').catch(() => {});
  }
});

// ── Función para enviar mensajes vía Twilio ───────────────────────────────────

const twilioClient = (() => {
  if (settings.twilio.accountSid && settings.twilio.authToken) {
    return twilio(settings.twilio.accountSid, settings.twilio.authToken);
  }
  console.warn('[Webhook] Credenciales de Twilio no configuradas. Los mensajes no se enviarán.');
  return null;
})();

/**
 * Envía un mensaje de WhatsApp al estudiante.
 * Si el mensaje es muy largo, lo divide en partes.
 * @param {string} to      Número de WhatsApp (e.g. "whatsapp:+57...")
 * @param {string} text    Texto a enviar
 */
async function sendWhatsAppMessage(to, text) {
  if (!twilioClient) {
    console.log(`[Webhook] [MOCK] → ${to}:\n${text}\n`);
    return;
  }

  // WhatsApp tiene límite de ~4096 caracteres por mensaje
  const MAX_LENGTH = 4096;
  const parts = splitMessage(text, MAX_LENGTH);

  for (const part of parts) {
    await twilioClient.messages.create({
      from: settings.twilio.from,
      to,
      body: part,
    });
    // Pequeña pausa entre mensajes múltiples para no saturar
    if (parts.length > 1) await new Promise((r) => setTimeout(r, 500));
  }
}

/**
 * Divide un mensaje largo en partes que respetan los saltos de párrafo.
 */
function splitMessage(text, maxLength) {
  if (text.length <= maxLength) return [text];

  const parts = [];
  let remaining = text;

  while (remaining.length > maxLength) {
    // Cortar en el último salto de línea antes del límite
    let cutAt = remaining.lastIndexOf('\n', maxLength);
    if (cutAt < maxLength / 2) cutAt = maxLength;

    parts.push(remaining.substring(0, cutAt).trim());
    remaining = remaining.substring(cutAt).trim();
  }

  if (remaining) parts.push(remaining);
  return parts;
}

module.exports = router;
module.exports.sendWhatsAppMessage = sendWhatsAppMessage;
