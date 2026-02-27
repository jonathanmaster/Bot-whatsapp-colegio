'use strict';

/**
 * horario.scraper.js
 * Ruta real: /schedule
 * Datos:     tabla HTML — class="table is-bordered is-striped is-narrow"
 *            Headers: Horas | Lunes | Martes | Miércoles | Jueves | Viernes
 */

const BaseScraper = require('./base.scraper');

const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'];

class HorarioScraper extends BaseScraper {
  constructor() { super('/schedule'); }

  async scrape(page) {
    // Esperar la tabla de horario
    const rows = await this.tableRows(page, 'table.is-bordered, table.is-striped, table');
    if (rows.length < 2) return { horario: {}, mensaje: 'Horario no disponible.' };

    // Fila 0 = headers: ["Horas", "Lunes", "Martes", ...]
    const headers = rows[0].map((h) =>
      h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
    );

    const horario = {};
    for (const dia of DIAS) {
      if (headers.some((h) => h.includes(dia))) horario[dia] = [];
    }

    // Filas siguientes = bloques horarios
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length < 2) continue;

      // Primera columna: número de hora + rango horario (ej: "1\n06:15 am -\n07:10 am")
      const horaRaw = row[0].replace(/\s+/g, ' ').trim();
      // Extraer el rango de hora (xx:xx am/pm - xx:xx am/pm)
      const horaMatch = horaRaw.match(/(\d{1,2}:\d{2}\s*[ap]m\s*-\s*\d{1,2}:\d{2}\s*[ap]m)/i);
      const hora = horaMatch ? horaMatch[1].replace(/\s+/g, ' ').trim() : horaRaw.substring(0, 20);

      for (let j = 1; j < row.length; j++) {
        const diaHeader = headers[j];
        const celda     = row[j];
        if (!celda || celda.trim() === '') continue;

        // OVY duplica el texto en cada celda ("6-02 :MATEMÁTICAS6-02 : MATEMÁTICAS")
        // Tomar solo la primera mitad limpia
        const materiaRaw = celda.replace(/\s+/g, ' ').trim();
        // El patrón es "GRUPO :MATERIA" — extraer solo la materia
        const materiaMatch = materiaRaw.match(/\d+-\d+\s*:\s*([^6]+?)(?:\s*\d+-\d+|$)/);
        const materia = materiaMatch
          ? materiaMatch[1].trim()
          : materiaRaw.split(/\d+-\d+/)[1]?.replace(/[:]/g, '').trim() || materiaRaw;

        const diaKey = DIAS.find((d) => diaHeader.includes(d));
        if (diaKey && materia) {
          horario[diaKey].push({ hora, materia: cleanText(materia) });
        }
      }
    }

    return { horario };
  }
}

function cleanText(str) {
  return str.replace(/\s+/g, ' ').trim();
}

module.exports = new HorarioScraper();
