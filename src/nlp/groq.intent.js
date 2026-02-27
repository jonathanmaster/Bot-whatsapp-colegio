'use strict';

/**
 * groq.intent.js
 * Usa Groq API (LLaMA 3.1 70B — gratuito) para interpretar mensajes de estudiantes
 * y convertirlos en intenciones estructuradas (JSON).
 *
 * Límites del tier gratuito de Groq:
 *   - 14,400 requests/día
 *   - 500,000 tokens/día
 * Suficiente para un colegio mediano.
 */

const Groq        = require('groq-sdk');
const CryptoJS    = require('crypto-js');
const sessionMgr  = require('../auth/session.manager');
const settings    = require('../../config/settings');

const groq = new Groq({ apiKey: settings.groq.apiKey });

// ── System Prompt ────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `Eres un asistente para un chatbot escolar del Colegio Padre Rafael García Herreros.
Tu única tarea es interpretar el mensaje de un estudiante y retornar un JSON con la función a ejecutar.

Funciones disponibles:
- getNotas(periodo?, materia?) → consultar calificaciones. Ejemplos de periodo: "1", "2", "3". Ejemplos de materia: "matematicas", "español", "ingles", "ciencias", "sociales", "fisica", "quimica", "biologia", "educacion fisica", "religion", "arte", "tecnologia"
- getHorario() → ver horario semanal de clases
- getNoticias() → últimas noticias del colegio
- getMensajes() → bandeja de mensajes internos (no leídos)
- getGuias(materia?) → guías enviadas por docentes
- getAgenda() → agenda del día y próximos días
- getRecursos(materia?) → materiales de estudio subidos por docentes
- getObservador() → anotaciones del observador (comportamiento)
- getBoletines(periodo?) → boletines académicos
- getAutoevaluacion() → autoevaluaciones pendientes
- getPerfil() → datos del perfil del estudiante
- getPazYSalvo() → estado del paz y salvo
- getGoogleTools() → herramientas de Google (Drive, Classroom, Gmail, Calendario)
- menu → mostrar menú general de opciones

Reglas estrictas:
1. Responde ÚNICAMENTE con JSON válido, sin texto adicional, sin backticks, sin markdown.
2. Si el mensaje es un saludo, "hola", "ayuda", "qué puedo hacer", retorna {"funcion": "menu"}
3. Si no puedes determinar la intención con confianza, retorna {"funcion": "menu"}
4. Normaliza las materias (sin tildes, en minúsculas).
5. Los parámetros son opcionales — solo inclúyelos si el estudiante los menciona explícitamente.

Ejemplos de respuestas correctas:
Mensaje: "¿Cuáles son mis notas?" → {"funcion": "getNotas"}
Mensaje: "¿Cómo voy en matemáticas?" → {"funcion": "getNotas", "parametros": {"materia": "matematicas"}}
Mensaje: "notas del segundo periodo" → {"funcion": "getNotas", "parametros": {"periodo": "2"}}
Mensaje: "mis notas de inglés en el período 3" → {"funcion": "getNotas", "parametros": {"materia": "ingles", "periodo": "3"}}
Mensaje: "¿tengo mensajes nuevos?" → {"funcion": "getMensajes"}
Mensaje: "horario del martes" → {"funcion": "getHorario"}
Mensaje: "guías de biología" → {"funcion": "getGuias", "parametros": {"materia": "biologia"}}
Mensaje: "¿cuándo tengo tareas?" → {"funcion": "getAgenda"}
Mensaje: "mi boletín" → {"funcion": "getBoletines"}
Mensaje: "paz y salvo" → {"funcion": "getPazYSalvo"}
Mensaje: "hola" → {"funcion": "menu"}`;

// ── Funciones de intención de fallback (menú numerado) ───────────────────────

const FALLBACK_MENU = { funcion: 'menu' };

// ── Hash para caché NLP ───────────────────────────────────────────────────────

function hashMessage(message) {
  return CryptoJS.MD5(message.toLowerCase().trim()).toString();
}

// ── Interpretación de mensajes rápidos sin IA ─────────────────────────────────

const QUICK_INTENTS = [
  { patterns: [/^(hola|hola!|hi|hey|buenas|buenos días|buenas tardes|buenas noches|saludo)/i], result: { funcion: 'menu' } },
  { patterns: [/^(menu|menú|opciones|ayuda|help|qué puedo hacer|que puedo hacer)/i],           result: { funcion: 'menu' } },
  { patterns: [/^(mis notas|notas|calificaciones|califs)$/i],                                   result: { funcion: 'getNotas' } },
  { patterns: [/^(horario|mi horario|clases)$/i],                                               result: { funcion: 'getHorario' } },
  { patterns: [/^(noticias|novedades)$/i],                                                       result: { funcion: 'getNoticias' } },
  { patterns: [/^(mensajes|mensajes nuevos|bandeja)$/i],                                        result: { funcion: 'getMensajes' } },
  { patterns: [/^(agenda|actividades|tareas del día)$/i],                                       result: { funcion: 'getAgenda' } },
  { patterns: [/^(guías|guias|mis guias|mis guías)$/i],                                         result: { funcion: 'getGuias' } },
  { patterns: [/^(recursos|materiales)$/i],                                                      result: { funcion: 'getRecursos' } },
  { patterns: [/^(observador|comportamiento|anotaciones)$/i],                                   result: { funcion: 'getObservador' } },
  { patterns: [/^(boletín|boletin|boletines|mis boletines)$/i],                                 result: { funcion: 'getBoletines' } },
  { patterns: [/^(autoevaluaci[oó]n|autoevaluaciones)$/i],                                      result: { funcion: 'getAutoevaluacion' } },
  { patterns: [/^(perfil|mis datos|mi perfil)$/i],                                               result: { funcion: 'getPerfil' } },
  { patterns: [/^(paz y salvo|paz\s*salvo|pazysalvo)$/i],                                        result: { funcion: 'getPazYSalvo' } },
  { patterns: [/^(google|drive|classroom|gmail|herramientas)$/i],                               result: { funcion: 'getGoogleTools' } },
];

/**
 * Intenta resolver el mensaje con reglas rápidas antes de llamar a Groq.
 * @param {string} message
 * @returns {object|null} Intent JSON o null si no hay coincidencia rápida
 */
function quickMatch(message) {
  const msg = message.trim();
  for (const entry of QUICK_INTENTS) {
    if (entry.patterns.some((p) => p.test(msg))) return entry.result;
  }
  return null;
}

// ── Función principal ─────────────────────────────────────────────────────────

/**
 * Interpreta un mensaje de estudiante y retorna la intención estructurada.
 * Orden de resolución:
 *   1. Reglas rápidas locales (sin API)
 *   2. Caché Redis (sin API)
 *   3. Groq API (LLaMA 3.1 70B)
 *   4. Fallback → menú
 *
 * @param {string} message  Mensaje del estudiante
 * @returns {{ funcion: string, parametros?: object }}
 */
async function interpretMessage(message) {
  if (!message || message.trim().length === 0) return FALLBACK_MENU;

  const trimmed = message.trim();

  // ── 1. Reglas rápidas ──────────────────────────────────────────────────────
  const quick = quickMatch(trimmed);
  if (quick) {
    console.log(`[Groq] Quick match para: "${trimmed}" → ${quick.funcion}`);
    return quick;
  }

  // ── 2. Caché NLP ───────────────────────────────────────────────────────────
  const hash   = hashMessage(trimmed);
  const cached = await sessionMgr.getNlpCache(hash);
  if (cached) {
    console.log(`[Groq] Cache hit para: "${trimmed}"`);
    return cached;
  }

  // ── 3. Llamada a Groq API ─────────────────────────────────────────────────
  if (!settings.groq.apiKey) {
    console.warn('[Groq] API key no configurada, usando fallback.');
    return FALLBACK_MENU;
  }

  try {
    const completion = await groq.chat.completions.create({
      model:       settings.groq.model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user',   content: trimmed },
      ],
      temperature:  0.1,
      max_tokens:   150,
      top_p:        1,
    });

    const raw = completion.choices[0]?.message?.content?.trim();
    if (!raw) return FALLBACK_MENU;

    // Parsear JSON — el modelo puede devolver backticks o texto extra ocasionalmente
    const jsonStr = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const intent = JSON.parse(jsonStr);

    // Validar estructura mínima
    if (!intent.funcion || typeof intent.funcion !== 'string') {
      return FALLBACK_MENU;
    }

    console.log(`[Groq] Interpretación: "${trimmed}" → ${intent.funcion}`);

    // Guardar en caché
    await sessionMgr.setNlpCache(hash, intent);

    return intent;

  } catch (err) {
    console.error(`[Groq] Error al interpretar mensaje:`, err.message);
    return FALLBACK_MENU;
  }
}

module.exports = { interpretMessage };
