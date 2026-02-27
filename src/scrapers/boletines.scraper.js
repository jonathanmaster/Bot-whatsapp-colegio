'use strict';

/**
 * boletines.scraper.js
 * Ruta real: /report-cards
 * Datos:     tabla HTML — Headers: "Foto" | "Calendario" | "Curso" | "Periodos" | "Final"
 *            Cada fila = un año escolar con links para ver/descargar boletín por período.
 */

const BaseScraper = require('./base.scraper');

class BoletinesScraper extends BaseScraper {
  constructor() { super('/report-cards'); }

  async scrape(page, { periodo } = {}) {
    await page.waitForSelector('table', { timeout: 10000 }).catch(() => {});

    const rows = await this.tableRows(page, 'table');
    if (rows.length < 2) return { boletines: [], mensaje: 'No hay boletines disponibles.' };

    // headers: Foto | Calendario | Curso | Periodos | Final
    const dataRows = rows.slice(1).filter((r) => r.length >= 3);

    const boletines = dataRows.map((row) => ({
      año:      (row[1] || '').trim(),
      curso:    (row[2] || '').trim(),
      periodos: (row[3] || '').trim(),  // e.g. "1P  2P  3P  4P"
      final:    (row[4] || '').trim(),
    })).filter((b) => b.año);

    // Filtrar por período específico si se solicita
    let resultado = boletines;
    if (periodo) {
      resultado = boletines.map((b) => ({
        ...b,
        periodoSolicitado: `${periodo}P`,
        disponible: b.periodos.includes(`${periodo}P`),
      }));
    }

    return { boletines: resultado };
  }
}

module.exports = new BoletinesScraper();
