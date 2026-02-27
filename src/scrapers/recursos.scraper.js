'use strict';

/**
 * recursos.scraper.js
 * Ruta real: /class-files (misma que guias)
 *
 * Sin materia: lista asignaturas con conteo de archivos.
 * Con materia:  llama /class-sheets/{id}/attachments y retorna archivos
 *              individuales con título, fecha y URL de descarga.
 */

const BaseScraper = require('./base.scraper');

const OVY_BASE = require('../../config/settings').ovy.baseUrl;

class RecursosScraper extends BaseScraper {
  constructor() { super('/class-files'); }

  async scrape(page, { materia } = {}) {
    const props  = await this.getInertiaProps(page);
    let subjects = props.studentGrades || [];

    if (materia) {
      const q = normalize(materia);
      const matches = subjects.filter((s) => normalize(s.name).includes(q));

      if (matches.length === 0) return { recursos: [], detalle: true };

      const recursos = [];
      for (const s of matches) {
        const archivos = await this.fetchAttachments(page, s.id);
        recursos.push({
          titulo:  s.name,
          materia: s.name,
          docente: s.teacher
            ? `${s.teacher.first_name} ${s.teacher.last_name}`.trim()
            : null,
          archivos,
          total:  archivos.length,
          nuevos: s.new_media_count || 0,
        });
      }
      return { recursos, detalle: true };
    }

    const recursos = subjects
      .filter((s) => s.media_count > 0)
      .map((s) => ({
        titulo:  s.name,
        materia: s.name,
        tipo:    'Archivos de clase',
        docente: s.teacher
          ? `${s.teacher.first_name} ${s.teacher.last_name}`.trim()
          : null,
        total:  s.media_count  || 0,
        nuevos: s.new_media_count || 0,
      }));

    return { recursos, detalle: false };
  }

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

module.exports = new RecursosScraper();
