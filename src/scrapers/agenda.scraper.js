'use strict';

/**
 * agenda.scraper.js
 * Ruta real: /daily
 * Datos:     props.dailys — array de actividades con fecha, título, descripción, tipo
 *
 * Cada entry: { id, date, day, title, description, type: { name, hex_color }, by: { name } }
 */

const BaseScraper = require('./base.scraper');

class AgendaScraper extends BaseScraper {
  constructor() { super('/daily'); }

  async scrape(page) {
    const props = await this.getInertiaProps(page);
    const dailys = props.dailys || [];

    if (dailys.length === 0) {
      return { actividades: [], mensaje: 'No hay actividades en la agenda de esta semana.' };
    }

    const actividades = dailys.slice(0, 10).map((d) => ({
      fecha:     formatDate(d.date),
      dia:       d.day || null,
      actividad: d.title || 'Sin título',
      descripcion: d.description
        ? d.description.replace(/<[^>]+>/g, '').trim().substring(0, 200)
        : null,
      tipo:      d.type?.name || null,
      docente:   d.by?.name || null,
    }));

    return { actividades };
  }
}

function formatDate(isoDate) {
  if (!isoDate) return 'Sin fecha';
  try {
    const d = new Date(isoDate);
    return d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });
  } catch {
    return isoDate.substring(0, 10);
  }
}

module.exports = new AgendaScraper();
