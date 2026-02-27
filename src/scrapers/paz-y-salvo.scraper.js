'use strict';

/**
 * paz-y-salvo.scraper.js
 * Ruta real: /checklists
 * Datos:     tabla HTML y/o props.checklists
 */

const BaseScraper = require('./base.scraper');

class PazYSalvoScraper extends BaseScraper {
  constructor() { super('/checklists'); }

  async scrape(page) {
    const props = await this.getInertiaProps(page);

    // Intentar desde props primero
    const checklists = props.checklists || props.checklist || [];
    if (Array.isArray(checklists) && checklists.length > 0) {
      const pendientes = checklists.filter((c) =>
        c.status?.toLowerCase().includes('pend') || !c.completed
      ).map((c) => ({
        concepto: c.name || c.description || c.title || '—',
        valor:    c.value || c.amount || null,
        estado:   c.status || 'Pendiente',
      }));

      return {
        estado:   pendientes.length === 0 ? 'Al día' : 'Con pendientes',
        tienePaz: pendientes.length === 0,
        pendientes,
      };
    }

    // Fallback: tabla HTML
    await page.waitForSelector('table', { timeout: 8000 }).catch(() => {});
    const rows = await this.tableRows(page, 'table');

    const pendientes = [];
    if (rows.length > 1) {
      const headers = rows[0].map((h) => h.toLowerCase());
      for (const row of rows.slice(1)) {
        if (row.length < 2) continue;
        const conceptoIdx = headers.findIndex((h) => h.includes('concepto') || h.includes('descripci'));
        const estadoIdx   = headers.findIndex((h) => h.includes('estado'));
        const valorIdx    = headers.findIndex((h) => h.includes('valor') || h.includes('monto'));
        const rowEstado   = row[estadoIdx >= 0 ? estadoIdx : -1] || '';

        if (rowEstado.toLowerCase().includes('pend') || !rowEstado) {
          pendientes.push({
            concepto: row[conceptoIdx >= 0 ? conceptoIdx : 0] || '—',
            valor:    row[valorIdx    >= 0 ? valorIdx    : -1] || null,
          });
        }
      }
    }

    // Sin tabla ni props → sin pendientes
    return {
      estado:   pendientes.length === 0 ? 'Al día' : 'Con pendientes',
      tienePaz: pendientes.length === 0,
      pendientes,
    };
  }
}

module.exports = new PazYSalvoScraper();
