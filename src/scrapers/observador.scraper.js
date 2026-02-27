'use strict';

/**
 * observador.scraper.js
 * Ruta real: /observations
 * Datos:     props.observations — array de anotaciones del observador
 *            Si está vacío, el estudiante no tiene anotaciones (excelente).
 */

const BaseScraper = require('./base.scraper');

class ObservadorScraper extends BaseScraper {
  constructor() { super('/observations'); }

  async scrape(page) {
    const props = await this.getInertiaProps(page);
    const observations = props.observations || [];

    if (observations.length === 0) {
      return { anotaciones: [], mensaje: 'No tienes anotaciones en el observador.' };
    }

    const anotaciones = observations.slice(0, 10).map((o) => ({
      fecha:       formatDate(o.date || o.created_at),
      descripcion: (o.description || o.observation || o.content || 'Sin descripción')
        .replace(/<[^>]+>/g, '').trim().substring(0, 300),
      tipo:    o.type?.name || o.category || null,
      docente: o.teacher?.name || o.by?.name || null,
    }));

    return { anotaciones };
  }
}

function formatDate(isoDate) {
  if (!isoDate) return 'Sin fecha';
  try {
    const d = new Date(isoDate);
    return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return isoDate.substring(0, 10);
  }
}

module.exports = new ObservadorScraper();
