'use strict';

/**
 * app.js — Entry point del servidor Express
 * Chatbot de WhatsApp para estudiantes — Portal OVY
 * Colegio Padre Rafael García Herreros
 */

require('dotenv').config();

const express        = require('express');
const whatsappRouter = require('./webhook/whatsapp.handler');

const settings = require('../config/settings');

const app = express();

// Confiar en el proxy de ngrok/Railway/Render para rate limiting correcto
app.set('trust proxy', 1);

// ── Middleware ────────────────────────────────────────────────────────────────

// Parsear bodies de Twilio (application/x-www-form-urlencoded)
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Logging básico de requests (sin datos sensibles)
app.use((req, res, next) => {
  if (req.path !== '/health') {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  }
  next();
});

// ── Rutas ─────────────────────────────────────────────────────────────────────

// Health check (para Railway/Render keep-alive)
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Webhook de WhatsApp
app.use('/webhook', whatsappRouter);

// 404
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler global
app.use((err, req, res, next) => {
  console.error('[App] Error no manejado:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Inicio del servidor ───────────────────────────────────────────────────────

const PORT = settings.port;

app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════╗
║  🤖 Chatbot OVY — Colegio Padre Rafael García Herreros ║
╠══════════════════════════════════════════════════════╣
║  Puerto:     ${PORT.toString().padEnd(38)}║
║  Entorno:    ${settings.nodeEnv.padEnd(38)}║
║  Webhook:    http://localhost:${PORT}/webhook            ║
║  Health:     http://localhost:${PORT}/health             ║
╚══════════════════════════════════════════════════════╝
  `);

  if (settings.isDev) {
    console.log('📋 Recuerda exponer el webhook con ngrok:');
    console.log(`   ngrok http ${PORT}`);
    console.log('   Luego configura la URL en el dashboard de Twilio.\n');
  }
});

module.exports = app;
