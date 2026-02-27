'use strict';

/**
 * notas.scraper.js
 * Ruta real: /student/grades
 *
 * Estructura real de props:
 *   props.studentGrades[]  → cada asignatura
 *     .name                → nombre materia
 *     .teacher             → { first_name, last_name }
 *     .periods[]           → [] si no hay notas aún
 *       .id                → id del periodo (ej: 13)
 *       .period_grade.visual_score  → nota parcial actual
 *       .cumulative_grade  → nota acumulada (principal)
 *       .progress          → % del periodo evaluado
 *   props.periods.periods[] → [{ id, name, label, range_date }]
 */

const BaseScraper = require('./base.scraper');

class NotasScraper extends BaseScraper {
  constructor() { super('/student/grades'); }

  async scrape(page, { periodo, materia } = {}) {
    const props = await this.getInertiaProps(page);

    const studentGrades = props.studentGrades || [];

    if (studentGrades.length === 0) {
      return { notas: [], promedio: null };
    }

    // Construir mapa periodo id → etiqueta (ej: 13 → "1P")
    const periodMap = {};
    for (const p of (props.periods?.periods || [])) {
      periodMap[p.id] = p.label || p.name || null;
    }

    let notas = [];

    for (const subject of studentGrades) {
      const nombre  = subject.name || 'Sin nombre';
      const docente = subject.teacher
        ? `${subject.teacher.first_name} ${subject.teacher.last_name}`.trim()
        : null;

      if (!subject.periods || subject.periods.length === 0) {
        // Sin calificaciones registradas aún
        notas.push({ materia: nombre, docente, nota: null, notaParcial: null, progreso: null, periodo: null });
        continue;
      }

      for (const p of subject.periods) {
        const notaAcumulada = p.cumulative_grade   ?? null;  // Nota acumulada (la principal)
        const notaParcial   = p.period_grade?.visual_score ?? null;  // Nota del periodo actual
        const progreso      = p.progress           ?? null;  // % evaluado del periodo
        const periodoLabel  = periodMap[p.id]      || null;

        notas.push({
          materia:     nombre,
          docente,
          nota:        notaAcumulada != null ? String(notaAcumulada) : '--',
          notaParcial: notaParcial   != null ? String(notaParcial)   : null,
          progreso,
          periodo:     periodoLabel,
        });
      }
    }

    // Filtrar por materia
    if (materia) {
      const m = normalize(materia);
      notas = notas.filter((n) => normalize(n.materia).includes(m));
    }

    // Filtrar por período
    if (periodo) {
      notas = notas.filter((n) => {
        if (!n.periodo) return true;
        return n.periodo.includes(String(periodo));
      });
    }

    // Promedio de notas acumuladas numéricas
    const califs  = notas.map((n) => parseFloat(n.nota)).filter((v) => !isNaN(v));
    const promedio = califs.length > 0
      ? (califs.reduce((a, b) => a + b, 0) / califs.length).toFixed(1)
      : null;

    return { notas, promedio };
  }
}

function normalize(str) {
  return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

module.exports = new NotasScraper();
