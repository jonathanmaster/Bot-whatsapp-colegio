'use strict';

/**
 * autoevaluacion.scraper.js
 * Ruta real: /self-assessments
 * Datos:     props.classSheets — array de asignaturas con self_assessment_count
 *
 * Cada entry: { id, name, teacher, self_assessment_count, completed_self_assessment_count }
 */

const BaseScraper = require('./base.scraper');

class AutoevaluacionScraper extends BaseScraper {
  constructor() { super('/self-assessments'); }

  async scrape(page) {
    const props = await this.getInertiaProps(page);
    const classSheets = props.classSheets || [];

    const pendientes  = [];
    const completadas = [];

    for (const s of classSheets) {
      const total     = s.self_assessment_count || 0;
      const completed = s.completed_self_assessment_count || 0;
      const pending   = total - completed;
      const materia   = s.name || 'Sin nombre';

      if (pending > 0) {
        pendientes.push({ materia, pendientes: pending, total });
      } else if (completed > 0) {
        completadas.push({ materia, completadas: completed });
      }
    }

    return { pendientes, completadas };
  }
}

module.exports = new AutoevaluacionScraper();
