'use strict';

/**
 * whatsapp.formatter.js
 * Convierte los datos extraídos por los scrapers en mensajes
 * formateados para WhatsApp (Markdown de WhatsApp: *negrita*, _cursiva_).
 */

// ── Utilidades ─────────────────────────────────────────────────────────────────

function cap(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

function gradeEmoji(nota) {
  const n = parseFloat(nota);
  if (isNaN(n)) return '';
  if (n >= 4.5) return '🌟';
  if (n >= 4.0) return '✅';
  if (n >= 3.5) return '👍';
  if (n >= 3.0) return '⚠️';
  return '❌';
}

// ── Despachador principal ─────────────────────────────────────────────────────

/**
 * @param {string} funcion   Nombre de la función (getNotas, getHorario, etc.)
 * @param {object} data      Datos retornados por el scraper
 * @param {object} parametros  Parámetros de la consulta original
 * @returns {string}  Texto formateado para WhatsApp
 */
function format(funcion, data, parametros = {}) {
  switch (funcion) {
    case 'getNotas':          return formatNotas(data, parametros);
    case 'getHorario':        return formatHorario(data);
    case 'getNoticias':       return formatNoticias(data);
    case 'getMensajes':       return formatMensajes(data);
    case 'getGuias':          return formatGuias(data, parametros);
    case 'getAgenda':         return formatAgenda(data);
    case 'getRecursos':       return formatRecursos(data, parametros);
    case 'getObservador':     return formatObservador(data);
    case 'getBoletines':      return formatBoletines(data, parametros);
    case 'getAutoevaluacion': return formatAutoevaluacion(data);
    case 'getPerfil':         return formatPerfil(data);
    case 'getPazYSalvo':      return formatPazYSalvo(data);
    case 'getGoogleTools':    return formatGoogleTools();
    default:                  return formatMenu();
  }
}

// ── Menú general ──────────────────────────────────────────────────────────────

function formatMenu() {
  return `📚 *¿En qué te puedo ayudar?*

Puedes preguntarme sobre cualquiera de estas opciones:

📊 *Notas* — Mis calificaciones / cómo voy en matemáticas
🗓 *Horario* — Mi horario de clases
📰 *Noticias* — Últimas noticias del colegio
📨 *Mensajes* — Mensajes nuevos / bandeja de entrada
📚 *Guías* — Guías de docentes / tareas de biología
📋 *Agenda* — Qué tengo hoy / actividades
📁 *Recursos* — Materiales de estudio
📓 *Observador* — Mis anotaciones
📑 *Boletines* — Mi boletín del período
✅ *Autoevaluación* — Evaluaciones pendientes
👤 *Perfil* — Mis datos
🛡️ *Paz y Salvo* — Estado del paz y salvo
🔗 *Google* — Herramientas de Google

_Escribe tu pregunta en lenguaje natural o usa una de las palabras clave._`;
}

// ── Formateadores por sección ─────────────────────────────────────────────────

function formatNotas(data, { periodo, materia } = {}) {
  const { notas, promedio } = data;

  if (!notas || notas.length === 0) {
    const filtro = materia ? ` de *${cap(materia)}*` : '';
    const per    = periodo ? ` del período ${periodo}` : '';
    return `📊 No se encontraron notas${filtro}${per}.\n\nVerifica en el portal: colpadrerafaelgarciaherreros.edu.co/ovy`;
  }

  const periodoLabel = periodo ? ` — Período ${periodo}` : '';
  const materiaLabel = materia ? ` — ${cap(materia)}` : '';
  let msg = `📊 *Notas${periodoLabel}${materiaLabel}*\n\n`;

  // Separar con notas y sin notas
  const conNota  = notas.filter((n) => n.nota && n.nota !== '--' && n.nota !== 'null');
  const sinNota  = notas.filter((n) => !n.nota || n.nota === '--' || n.nota === 'null');

  for (const n of conNota) {
    const emoji = gradeEmoji(n.nota);
    msg += `• *${n.materia}*: *${n.nota}* ${emoji}`;
    // Mostrar nota parcial si es diferente a la acumulada
    if (n.notaParcial && n.notaParcial !== n.nota) {
      msg += ` _(parcial: ${n.notaParcial})_`;
    }
    if (n.progreso != null) {
      msg += ` — ${n.progreso}% avance`;
    }
    msg += '\n';
  }

  if (sinNota.length > 0) {
    if (conNota.length > 0) msg += '\n';
    msg += `_Sin calificación aún (${sinNota.length}):_\n`;
    for (const n of sinNota) {
      msg += `• ${n.materia}\n`;
    }
  }

  if (promedio) {
    msg += `\n📈 *Promedio: ${promedio}*`;
  }

  return msg;
}

function formatHorario(data) {
  const { horario, mensaje } = data;

  if (mensaje) return `🗓 ${mensaje}`;
  if (!horario || Object.keys(horario).length === 0) {
    return '🗓 No se pudo cargar el horario. Verifica en el portal OVY.';
  }

  let msg = '🗓 *Mi Horario Semanal*\n';

  const ordenDias = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const diasDisponibles = Object.keys(horario);

  const dias = ordenDias.filter((d) => diasDisponibles.some((k) => k.includes(d)));

  for (const dia of dias) {
    const diaKey = diasDisponibles.find((k) => k.includes(dia));
    const clases = (horario[diaKey] || []).filter((c) =>
      c.materia && c.materia.toUpperCase() !== cap(dia).toUpperCase() &&
      !c.materia.toLowerCase().includes('hora')
    );
    if (clases.length === 0) continue;

    msg += `\n*${cap(dia)}:*\n`;
    for (const clase of clases) {
      msg += `  ${clase.hora} → ${clase.materia}\n`;
    }
  }

  return msg;
}

function formatNoticias(data) {
  const { noticias } = data;

  if (!noticias || noticias.length === 0) {
    return '📰 No hay noticias disponibles en este momento.';
  }

  let msg = '📰 *Últimas Noticias del Colegio*\n\n';

  noticias.forEach((n, i) => {
    msg += `*${i + 1}. ${n.titulo}*\n`;
    msg += `📅 ${n.fecha}\n`;
    if (n.resumen) msg += `${n.resumen.substring(0, 150)}${n.resumen.length > 150 ? '...' : ''}\n`;
    if (n.tieneAdjunto) msg += `📎 Tiene archivo adjunto\n`;
    msg += '\n';
  });

  msg += '_Para ver el contenido completo ingresa al portal OVY._';
  return msg;
}

function formatMensajes(data) {
  const { mensajes, noLeidos, total } = data;

  if (!mensajes || total === 0) {
    return '📨 No tienes mensajes nuevos.';
  }

  const countLabel = noLeidos > 0
    ? `*${noLeidos} mensaje${noLeidos !== 1 ? 's' : ''} no leído${noLeidos !== 1 ? 's' : ''}*`
    : `*${total} mensaje${total !== 1 ? 's' : ''}*`;

  let msg = `📨 *Mensajes — ${countLabel}*\n\n`;

  const numbers = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];
  mensajes.forEach((m, i) => {
    msg += `${numbers[i] || `${i + 1}.`} *${m.remitente}*\n`;
    msg += `   📅 ${m.fecha}\n`;
    msg += `   ${m.asunto}\n\n`;
  });

  msg += '_Para responder mensajes ingresa al portal: colpadrerafaelgarciaherreros.edu.co/ovy_';
  return msg;
}

function formatGuias(data, { materia } = {}) {
  const { guias, detalle } = data;

  const materiaLabel = materia ? ` de *${cap(materia)}*` : '';

  if (!guias || guias.length === 0) {
    return `📚 No hay archivos de clase disponibles${materiaLabel}.`;
  }

  let msg = `📚 *Archivos de Clase${materiaLabel}*\n\n`;

  if (detalle) {
    // Vista detallada: archivos individuales con fecha y link
    for (const g of guias) {
      msg += `*${g.materia}*\n`;
      if (g.docente) msg += `👩‍🏫 ${g.docente}\n`;

      if (!g.archivos || g.archivos.length === 0) {
        msg += `_Sin archivos disponibles_\n\n`;
        continue;
      }

      for (const a of g.archivos) {
        const nuevo = a.esNuevo ? ' 🆕' : '';
        msg += `\n📄 *${a.titulo}*${nuevo}\n`;
        if (a.fecha) msg += `📅 ${a.fecha}\n`;
        if (a.url)   msg += `🔗 ${a.url}\n`;
      }
      msg += '\n';
    }
  } else {
    // Vista resumen: conteo por asignatura
    guias.forEach((g, i) => {
      msg += `*${i + 1}. ${g.materia}*\n`;
      if (g.docente) msg += `   👩‍🏫 ${g.docente}\n`;
      msg += `   📄 ${g.total} archivo${g.total !== 1 ? 's' : ''}`;
      if (g.nuevos > 0) msg += ` _(${g.nuevos} nuevo${g.nuevos !== 1 ? 's' : ''})_ 🆕`;
      msg += '\n\n';
    });
    msg += '_Para ver los archivos de una materia escribe: "guías de biología" (o la materia que quieras)._';
  }

  return msg;
}

function formatAgenda(data) {
  const { actividades, mensaje } = data;

  if (mensaje) return `📋 ${mensaje}`;
  if (!actividades || actividades.length === 0) {
    return '📋 No hay actividades en la agenda de esta semana.';
  }

  let msg = '📋 *Mi Agenda*\n\n';

  actividades.forEach((a) => {
    msg += `📅 *${a.fecha}*\n`;
    msg += `   *${a.actividad}*\n`;
    if (a.descripcion) msg += `   ${a.descripcion.substring(0, 150)}\n`;
    if (a.tipo)        msg += `   🏷️ ${a.tipo}\n`;
    if (a.docente)     msg += `   👩‍🏫 ${a.docente}\n`;
    msg += '\n';
  });

  return msg;
}

function formatRecursos(data, { materia } = {}) {
  const { recursos, detalle } = data;

  const materiaLabel = materia ? ` de *${cap(materia)}*` : '';

  if (!recursos || recursos.length === 0) {
    return `📁 No hay recursos disponibles${materiaLabel}.`;
  }

  let msg = `📁 *Recursos de Estudio${materiaLabel}*\n\n`;

  if (detalle) {
    for (const r of recursos) {
      msg += `*${r.materia}*\n`;
      if (r.docente) msg += `👩‍🏫 ${r.docente}\n`;

      if (!r.archivos || r.archivos.length === 0) {
        msg += `_Sin archivos disponibles_\n\n`;
        continue;
      }

      for (const a of r.archivos) {
        const nuevo = a.esNuevo ? ' 🆕' : '';
        msg += `\n📄 *${a.titulo}*${nuevo}\n`;
        if (a.fecha) msg += `📅 ${a.fecha}\n`;
        if (a.url)   msg += `🔗 ${a.url}\n`;
      }
      msg += '\n';
    }
  } else {
    recursos.forEach((r, i) => {
      msg += `*${i + 1}. ${r.titulo}*\n`;
      if (r.docente) msg += `   👩‍🏫 ${r.docente}\n`;
      msg += `   📄 ${r.total} archivo${r.total !== 1 ? 's' : ''}`;
      if (r.nuevos > 0) msg += ` _(${r.nuevos} nuevo${r.nuevos !== 1 ? 's' : ''})_ 🆕`;
      msg += '\n\n';
    });
    msg += '_Para ver los archivos de una materia escribe: "recursos de matemáticas"._';
  }

  return msg;
}

function formatObservador(data) {
  const { anotaciones, mensaje } = data;

  if (mensaje) return `📓 ${mensaje}`;
  if (!anotaciones || anotaciones.length === 0) {
    return '📓 No hay anotaciones en tu observador. ¡Sigue así! 🌟';
  }

  let msg = `📓 *Observador — ${anotaciones.length} anotación${anotaciones.length !== 1 ? 'es' : ''}*\n\n`;

  anotaciones.forEach((a, i) => {
    msg += `*${i + 1}.* 📅 ${a.fecha}\n`;
    if (a.tipo)       msg += `   Tipo: ${a.tipo}\n`;
    msg += `   ${a.descripcion.substring(0, 200)}\n`;
    if (a.docente)    msg += `   👩‍🏫 ${a.docente}\n`;
    msg += '\n';
  });

  return msg;
}

function formatBoletines(data, { periodo } = {}) {
  const { boletines, mensaje } = data;

  if (mensaje) return `📑 ${mensaje}`;
  if (!boletines || boletines.length === 0) {
    return '📑 No hay boletines disponibles en este momento.';
  }

  const periodoLabel = periodo ? ` — Período ${periodo}` : '';
  let msg = `📑 *Boletines Académicos${periodoLabel}*\n\n`;

  for (const b of boletines) {
    msg += `📅 *Año ${b.año}* — Grado ${b.curso}\n`;
    msg += `   Períodos: ${b.periodos}\n`;
    msg += '\n';
  }

  msg += '_Descarga tu boletín completo en el portal OVY:_\n';
  msg += '_colpadrerafaelgarciaherreros.edu.co/ovy_';
  return msg;
}

function formatAutoevaluacion(data) {
  const { pendientes, completadas } = data;

  if (pendientes.length === 0 && completadas.length === 0) {
    return '✅ No hay autoevaluaciones asignadas en este período.';
  }

  let msg = '✅ *Autoevaluaciones*\n\n';

  if (pendientes.length > 0) {
    msg += `⏰ *Con pendientes (${pendientes.length}):*\n`;
    pendientes.forEach((p) => {
      msg += `• *${p.materia}*: ${p.pendientes} pendiente${p.pendientes !== 1 ? 's' : ''} de ${p.total}\n`;
    });
    msg += '\n';
  }

  if (completadas.length > 0) {
    msg += `✔️ *Completadas (${completadas.length}):*\n`;
    completadas.forEach((c) => {
      msg += `• ${c.materia}\n`;
    });
  }

  if (pendientes.length > 0) {
    msg += '\n_Realiza tus autoevaluaciones en el portal OVY._';
  }

  return msg;
}

function formatPerfil(data) {
  const { perfil } = data;

  if (!perfil) {
    return '👤 No se pudieron cargar los datos del perfil. Verifica en el portal OVY.';
  }

  let msg = '👤 *Mi Perfil*\n\n';

  const displayMap = {
    nombre:           '👤 Nombre',
    grado:            '🏫 Grado',
    jornada:          '⏰ Jornada',
    sede:             '🏛️ Sede',
    documento:        '🪪 Documento',
    email:            '📧 Email institucional',
    celular:          '📱 Celular',
    direccion:        '📍 Dirección',
    acudiente:        '👪 Acudiente',
    celularAcudiente: '📱 Cel. acudiente',
  };

  for (const [key, label] of Object.entries(displayMap)) {
    if (perfil[key]) {
      msg += `${label}: *${perfil[key]}*\n`;
    }
  }

  return msg;
}

function formatPazYSalvo(data) {
  const { estado, tienePaz, pendientes } = data;

  let msg = '🛡️ *Paz y Salvo*\n\n';

  if (tienePaz) {
    msg += '✅ *¡Tienes paz y salvo!* No tienes pendientes.\n';
  } else if (pendientes && pendientes.length > 0) {
    msg += `⚠️ *Tienes ${pendientes.length} pendiente${pendientes.length !== 1 ? 's' : ''}:*\n\n`;
    pendientes.forEach((p) => {
      msg += `• ${p.concepto}`;
      if (p.valor) msg += ` — ${p.valor}`;
      msg += '\n';
    });
    msg += '\n_Dirígete a la secretaría del colegio para regularizar tu situación._';
  } else {
    msg += `Estado: *${estado}*\n`;
    msg += '_Para más detalles ingresa al portal OVY._';
  }

  return msg;
}

function formatGoogleTools() {
  return `🔗 *Herramientas de Google disponibles en OVY:*

📁 *Google Drive* — Almacena y comparte archivos
🎓 *Google Classroom* — Clases y tareas virtuales
📧 *Gmail institucional* — Correo del colegio
📅 *Google Calendario* — Eventos y recordatorios

Accede desde: *colpadrerafaelgarciaherreros.edu.co/ovy*

_Ingresa con tu cuenta institucional del colegio._`;
}

module.exports = {
  format,
  formatMenu,
  formatGoogleTools,
};
