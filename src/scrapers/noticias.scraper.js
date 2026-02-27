'use strict';

/**
 * noticias.scraper.js
 * Ruta real: /calendar
 * Datos:     props.events (eventos institucionales) + props.holidays (festivos)
 *
 * No hay sección de "noticias" en OVY — se usa el calendario de eventos
 * como fuente de novedades institucionales.
 */

const BaseScraper = require('./base.scraper');

class NoticiasScraper extends BaseScraper {
  constructor() { super('/calendar'); }

  async scrape(page) {
    const props = await this.getInertiaProps(page);

    const events   = props.events   || [];
    const holidays = props.holidays || [];

    const noticias = [];

    // Próximos eventos institucionales
    const now = Date.now();
    const upcoming = events
      .filter((e) => new Date(e.date).getTime() >= now - 7 * 24 * 3600 * 1000) // últimos 7 días + futuros
      .slice(0, 5)
      .map((e) => ({
        titulo:  e.title || 'Evento institucional',
        fecha:   formatDate(e.date),
        resumen: null,
        tieneAdjunto: false,
      }));

    // Próximos festivos
    const upcomingHolidays = holidays
      .filter((h) => new Date(h.date).getTime() >= now)
      .slice(0, 3)
      .map((h) => ({
        titulo:  `Festivo: ${h.title}`,
        fecha:   formatDate(h.date),
        resumen: h.laborable === 'NO' ? 'Día no laborable' : null,
        tieneAdjunto: false,
      }));

    noticias.push(...upcoming, ...upcomingHolidays);

    if (noticias.length === 0) {
      return { noticias: [], mensaje: 'No hay eventos próximos en el calendario.' };
    }

    return { noticias };
  }
}

function formatDate(isoDate) {
  if (!isoDate) return 'Sin fecha';
  try {
    const d = new Date(isoDate);
    return d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
  } catch {
    return isoDate.substring(0, 10);
  }
}

module.exports = new NoticiasScraper();
