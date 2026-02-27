'use strict';

/**
 * guias.scraper.js
 * Ruta real: /class-files
 *
 * Sin materia: lista asignaturas con conteo de archivos.
 * Con materia:  llama /class-sheets/{id}/attachments por cada asignatura
 *              coincidente y retorna archivos individuales (título, fecha, URL).
 */

const BaseScraper = require('./base.scraper');

const OVY_BASE = require('../../config/settings').ovy.baseUrl;

class GuiasScraper extends BaseScraper {
  constructor() { super('/class-files'); }

  async scrape(page, { materia } = {}) {
    const props    = await this.getInertiaProps(page);
    let subjects   = props.studentGrades || [];

    if (materia) {
      // Vista detallada: filtrar asignatura y obtener archivos individuales
      const q = normalize(materia);
      const matches = subjects.filter((s) => normalize(s.name).includes(q));

      if (matches.length === 0) return { guias: [], detalle: true };

      const guias = [];
      for (const s of matches) {
        const archivos = await this.fetchAttachments(page, s.id);
        guias.push({
          materia: s.name,
          docente: s.teacher
            ? `${s.teacher.first_name} ${s.teacher.last_name}`.trim()
            : null,
          archivos,
          total:  archivos.length,
          nuevos: s.new_media_count || 0,
        });
      }
      return { guias, detalle: true };
    }

    // Vista resumen: todas las asignaturas con archivos
    const guias = subjects
      .filter((s) => s.media_count > 0)
      .map((s) => ({
        materia: s.name,
        docente: s.teacher
          ? `${s.teacher.first_name} ${s.teacher.last_name}`.trim()
          : null,
        total:  s.media_count,
        nuevos: s.new_media_count || 0,
      }));

    return { guias, detalle: false };
  }

  /** Obtiene archivos individuales de una asignatura vía API. */
  async fetchAttachments(page, subjectId) {
    try {
      const url  = `${OVY_BASE}/class-sheets/${subjectId}/attachments`;
      const resp = await page.request.get(url, { timeout: 10000 });
      const body = await resp.text();
      const json = JSON.parse(body);
      return (json.attachments || []).map((a) => ({
        titulo:  a.title  || 'Archivo',
        url:     a.url    || null,
        fecha:   a.created_at || null,
        esNuevo: a.new_media  || false,
      }));
    } catch {
      return [];
    }
  }
}

function normalize(str) {
  return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

module.exports = new GuiasScraper();
