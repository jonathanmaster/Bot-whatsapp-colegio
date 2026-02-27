'use strict';

/**
 * mensajes.scraper.js
 * Ruta real: /messages
 * Datos:     tabla HTML — Headers: "" | "De" | "Mensaje" | "Enviado"
 *
 * NOTA: los mensajes se cargan vía AJAX después del render inicial de Inertia.
 * Hay que esperar que las filas de datos existan en el DOM, no solo la tabla.
 */

const BaseScraper = require('./base.scraper');

class MensajesScraper extends BaseScraper {
  constructor() { super('/messages'); }

  async scrape(page) {
    // Esperar que el tbody tenga filas con datos reales (no solo la estructura)
    await page.waitForSelector(
      'table.is-striped.is-hoverable tbody tr td',
      { timeout: 15000 }
    ).catch(() => {});

    // Extraer filas del buzón de entrada con innerText para respetar saltos de línea
    const rows = await page.$$eval(
      'table.is-striped.is-hoverable tbody tr',
      (trs) =>
        trs.map((tr) =>
          Array.from(tr.querySelectorAll('td')).map(
            (td) => (td.innerText || td.textContent || '').trim()
          )
        )
    ).catch(() => []);

    // Celdas: [0]=checkbox vacío, [1]=remitente, [2]=asunto+preview, [3]=fecha
    const mensajes = rows
      .filter((row) => row.length >= 3 && row[1]?.trim())
      .map((row) => ({
        remitente: (row[1] || '').trim(),
        // El asunto está en la primera línea; la segunda es el preview del cuerpo
        asunto: (row[2] || '').split('\n')[0].trim().substring(0, 120),
        fecha:  (row[3] || '').trim(),
      }))
      .slice(0, 12);

    return { mensajes, noLeidos: mensajes.length, total: mensajes.length };
  }
}

module.exports = new MensajesScraper();
