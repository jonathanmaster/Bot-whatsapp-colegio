'use strict';

const mensajes = require('./src/scrapers/mensajes.scraper');
const notas    = require('./src/scrapers/notas.scraper');
const guias    = require('./src/scrapers/guias.scraper');
const fmt      = require('./src/formatters/whatsapp.formatter');

const numero = '5320082';

(async () => {
  // ── Mensajes ──────────────────────────────────────────────────────────────
  console.log('\n════════════ MENSAJES ════════════');
  const rm = await mensajes.run(numero);
  if (rm.ok) {
    console.log(fmt.format('getMensajes', rm.data, {}));
  } else {
    console.log('ERROR:', rm.error, rm.detail || '');
  }

  // ── Notas sin filtro ───────────────────────────────────────────────────────
  console.log('\n════════════ NOTAS (todas) ════════════');
  const rn = await notas.run(numero);
  if (rn.ok) {
    console.log(fmt.format('getNotas', rn.data, {}));
  } else {
    console.log('ERROR:', rn.error, rn.detail || '');
  }

  // ── Notas filtrando por materia ────────────────────────────────────────────
  console.log('\n════════════ NOTAS — matemáticas ════════════');
  const rnm = await notas.run(numero, { materia: 'matematicas' });
  if (rnm.ok) {
    console.log(fmt.format('getNotas', rnm.data, { materia: 'matematicas' }));
  } else {
    console.log('ERROR:', rnm.error);
  }

  // ── Guías sin filtro (resumen) ────────────────────────────────────────────
  console.log('\n════════════ GUÍAS (resumen) ════════════');
  const rg = await guias.run(numero);
  if (rg.ok) {
    console.log(fmt.format('getGuias', rg.data, {}));
  } else {
    console.log('ERROR:', rg.error, rg.detail || '');
  }

  // ── Guías filtrando por materia (detalle con archivos) ────────────────────
  console.log('\n════════════ GUÍAS — biología (detalle) ════════════');
  const rgb = await guias.run(numero, { materia: 'biologia' });
  if (rgb.ok) {
    console.log(fmt.format('getGuias', rgb.data, { materia: 'biologia' }));
  } else {
    console.log('ERROR:', rgb.error, rgb.detail || '');
  }
})();
