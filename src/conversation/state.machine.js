'use strict';

/**
 * state.machine.js
 * Maneja la máquina de estados de cada conversación de WhatsApp.
 *
 * Estados:
 *  NUEVO           → Primera interacción, pedir autenticación
 *  ESPERANDO_USUARIO   → Pidiendo el username de OVY
 *  ESPERANDO_PASSWORD  → Pidiendo la contraseña
 *  AUTENTICANDO    → Playwright procesando el login
 *  ACTIVO          → Sesión válida, procesando consultas normales
 *  PROCESANDO      → Consultando OVY (evitar consultas paralelas)
 *  SESION_EXPIRADA → La sesión de 8h venció
 */

const sessionMgr    = require('../auth/session.manager');
const { loginToOvy } = require('../auth/ovy.login');
const nlp           = require('../nlp/groq.intent');
const formatter     = require('../formatters/whatsapp.formatter');

// ── Router de scrapers ───────────────────────────────────────────────────────
const scrapers = {
  getNotas:          require('../scrapers/notas.scraper'),
  getHorario:        require('../scrapers/horario.scraper'),
  getNoticias:       require('../scrapers/noticias.scraper'),
  getMensajes:       require('../scrapers/mensajes.scraper'),
  getGuias:          require('../scrapers/guias.scraper'),
  getAgenda:         require('../scrapers/agenda.scraper'),
  getRecursos:       require('../scrapers/recursos.scraper'),
  getObservador:     require('../scrapers/observador.scraper'),
  getBoletines:      require('../scrapers/boletines.scraper'),
  getAutoevaluacion: require('../scrapers/autoevaluacion.scraper'),
  getPerfil:         require('../scrapers/perfil.scraper'),
  getPazYSalvo:      require('../scrapers/paz-y-salvo.scraper'),
};

// ── Procesador principal de mensajes ─────────────────────────────────────────

/**
 * Procesa un mensaje entrante de WhatsApp y retorna el texto de respuesta.
 * @param {string} from     Número de WhatsApp del estudiante (e.g. "whatsapp:+57300...")
 * @param {string} message  Texto del mensaje
 * @returns {string}        Texto de respuesta para el estudiante
 */
async function processMessage(from, message) {
  const state = await sessionMgr.getConversationState(from);

  console.log(`[StateMachine] Estado: ${state.status} | De: ${from} | Msg: "${message}"`);

  switch (state.status) {

    // ── Primer contacto ──────────────────────────────────────────────────────
    case 'NUEVO':
      return await handleNuevo(from);

    // ── Esperando usuario ────────────────────────────────────────────────────
    case 'ESPERANDO_USUARIO':
      return await handleEsperandoUsuario(from, message.trim());

    // ── Esperando contraseña ─────────────────────────────────────────────────
    case 'ESPERANDO_PASSWORD':
      return await handleEsperandoPassword(from, state, message.trim());

    // ── Procesando login (no debería recibir mensajes en este estado) ─────────
    case 'AUTENTICANDO':
      return '⏳ Aún estoy verificando tu cuenta. Por favor espera un momento...';

    // ── Sesión activa — procesar consulta ────────────────────────────────────
    case 'ACTIVO':
      return await handleActivo(from, state, message);

    // ── Ya está procesando una consulta anterior ──────────────────────────────
    case 'PROCESANDO':
      return '⏳ Estoy consultando tu información, espera un momento...';

    // ── Sesión expirada ───────────────────────────────────────────────────────
    case 'SESION_EXPIRADA':
      return await handleSesionExpirada(from);

    default:
      return await handleNuevo(from);
  }
}

// ── Handlers por estado ───────────────────────────────────────────────────────

async function handleNuevo(from) {
  await sessionMgr.setConversationState(from, { status: 'ESPERANDO_USUARIO' });

  return `👋 ¡Hola! Soy el asistente virtual del *Colegio Padre Rafael García Herreros*.

Para consultar tu información académica necesito vincular tu cuenta OVY.

¿Cuál es tu *usuario OVY*?`;
}

async function handleEsperandoUsuario(from, username) {
  if (!username || username.length < 3) {
    return '⚠️ El usuario parece muy corto. Por favor envía tu usuario OVY completo.';
  }

  await sessionMgr.setConversationState(from, {
    status:      'ESPERANDO_PASSWORD',
    tempUsername: username,
  });

  return `🔐 Ahora envíame tu *contraseña*:
_(No la guardaremos. Solo la usaremos para iniciar sesión en OVY)_`;
}

async function handleEsperandoPassword(from, state, password) {
  if (!password || password.length < 3) {
    return '⚠️ La contraseña parece muy corta. Intenta de nuevo.';
  }

  const username = state.tempUsername;
  if (!username) {
    // Estado inconsistente, reiniciar
    await sessionMgr.setConversationState(from, { status: 'NUEVO' });
    return '❌ Ocurrió un error. Por favor escribe "hola" para comenzar de nuevo.';
  }

  // Marcar como autenticando
  await sessionMgr.setConversationState(from, {
    status:      'AUTENTICANDO',
    tempUsername: null,  // Limpiar username del estado
  });

  // Ejecutar login en OVY
  let loginResult;
  try {
    loginResult = await loginToOvy(username, password, from);
  } catch (err) {
    console.error('[StateMachine] Error en login:', err);
    loginResult = { success: false, error: 'Error inesperado al conectar con OVY.' };
  }

  // La contraseña ya no está en memoria en este punto (variable local, GC la limpiará)

  if (!loginResult.success) {
    await sessionMgr.setConversationState(from, { status: 'ESPERANDO_USUARIO' });

    if (loginResult.error?.includes('incorrectos') || loginResult.error?.includes('incorrect')) {
      return `❌ *Usuario o contraseña incorrectos.*

Por favor verifica tus credenciales e intenta de nuevo.
¿Cuál es tu usuario OVY?`;
    }

    return `⚠️ ${loginResult.error || 'No se pudo conectar con el portal OVY.'}

Puedes intentarlo de nuevo enviando tu usuario:`;
  }

  // Login exitoso
  const nombre = loginResult.studentName || 'estudiante';
  await sessionMgr.setConversationState(from, {
    status:      'ACTIVO',
    studentName: nombre,
    loginAt:     Date.now(),
  });

  return `✅ *¡Listo${nombre !== 'estudiante' ? ', ' + nombre : ''}! Sesión activa.*

¿En qué te puedo ayudar? Puedes preguntarme en lenguaje natural, por ejemplo:

• _¿Cuáles son mis notas?_
• _¿Tengo mensajes nuevos?_
• _¿Cuál es mi horario?_
• _¿Hay guías nuevas de matemáticas?_

O escribe *menú* para ver todas las opciones.`;
}

async function handleActivo(from, state, message) {
  // Comandos especiales
  const msgLower = message.toLowerCase().trim();

  if (msgLower === 'salir' || msgLower === 'cerrar sesión' || msgLower === 'cerrar sesion' || msgLower === 'logout') {
    await sessionMgr.deleteSession(from);
    await sessionMgr.clearConversationState(from);
    return '👋 Sesión cerrada. ¡Hasta pronto!';
  }

  // Verificar rate limit
  const allowed = await sessionMgr.checkRateLimit(from);
  if (!allowed) {
    return '⚠️ Has realizado demasiadas consultas en poco tiempo. Por favor espera un minuto y vuelve a intentar.';
  }

  // Marcar como procesando
  await sessionMgr.setConversationState(from, { status: 'PROCESANDO' });

  let response;
  try {
    response = await executeQuery(from, message);
  } catch (err) {
    console.error('[StateMachine] Error al ejecutar consulta:', err);
    response = '❌ Ocurrió un error inesperado. Por favor intenta de nuevo.';
  } finally {
    // Restaurar estado activo (o marcar como expirado si la sesión venció)
    const currentState = await sessionMgr.getConversationState(from);
    if (currentState.status === 'PROCESANDO') {
      await sessionMgr.setConversationState(from, { status: 'ACTIVO' });
    }
  }

  return response;
}

async function handleSesionExpirada(from) {
  await sessionMgr.setConversationState(from, { status: 'ESPERANDO_USUARIO' });

  return `⏰ *Tu sesión ha expirado* (8 horas de inactividad).

Para continuar necesito que vincules tu cuenta nuevamente.
¿Cuál es tu *usuario OVY*?`;
}

// ── Ejecutor de consultas ─────────────────────────────────────────────────────

async function executeQuery(from, message) {
  // Interpretar intención con Groq/LLaMA
  let intent;
  try {
    intent = await nlp.interpretMessage(message);
  } catch {
    intent = { funcion: 'menu' };
  }

  const { funcion, parametros = {} } = intent;

  // Mostrar menú
  if (funcion === 'menu') {
    return formatter.formatMenu();
  }

  // Herramientas de Google (sin scraping)
  if (funcion === 'getGoogleTools') {
    return formatter.formatGoogleTools();
  }

  // Verificar que el scraper existe
  const scraper = scrapers[funcion];
  if (!scraper) {
    return formatter.formatMenu();
  }

  // Ejecutar scraper
  const result = await scraper.run(from, parametros);

  // Manejar errores del scraper
  if (!result.ok) {
    if (result.error === 'SESSION_EXPIRED') {
      await sessionMgr.setConversationState(from, { status: 'SESION_EXPIRADA' });
      return `⏰ *Tu sesión en OVY ha expirado.*

Necesito que te autentiques nuevamente. Envíame tu *usuario OVY*:`;
    }
    if (result.error === 'TIMEOUT') {
      return '⏱️ El portal OVY tardó demasiado en responder. Por favor intenta en unos minutos.';
    }
    return `⚠️ No pude obtener la información solicitada. El portal OVY puede estar presentando inconvenientes.

Intenta de nuevo en unos minutos o accede directamente en: colpadrerafaelgarciaherreros.edu.co/ovy`;
  }

  // Formatear respuesta según el tipo de función
  return formatter.format(funcion, result.data, parametros);
}

module.exports = { processMessage };
