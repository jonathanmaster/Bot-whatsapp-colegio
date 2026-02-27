'use strict';

const { chromium } = require('playwright');
const sessionMgr   = require('./src/auth/session.manager');

(async () => {
  const storageState = await sessionMgr.loadSession('5320082');
  if (!storageState) { console.log('SIN SESION'); process.exit(1); }

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const context  = await browser.newContext({ storageState });
  const page     = await context.newPage();

  // ─── MENSAJES: ver props.response completo ──────────────────────────────────
  console.log('\n========== MENSAJES props.response ==========');
  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/messages', { waitUntil: 'networkidle', timeout: 30000 });
  const propsMsg = await page.evaluate(() => {
    const app = document.querySelector('#app');
    return app ? JSON.parse(app.dataset.page || '{}').props : {};
  });
  console.log('response:', JSON.stringify(propsMsg.response, null, 2).substring(0, 3000));
  console.log('\nfilters:', JSON.stringify(propsMsg.filters, null, 2));
  console.log('\nacademic:', JSON.stringify(propsMsg.academic, null, 2));

  // ─── NOTAS: ver academic/academicCycles completo ────────────────────────────
  console.log('\n========== NOTAS academic ==========');
  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/student/grades', { waitUntil: 'networkidle', timeout: 30000 });
  const propsNotas = await page.evaluate(() => {
    const app = document.querySelector('#app');
    return app ? JSON.parse(app.dataset.page || '{}').props : {};
  });
  console.log('academic:', JSON.stringify(propsNotas.academic, null, 2));
  console.log('academicCycles:', JSON.stringify(propsNotas.academicCycles, null, 2).substring(0, 1000));
  // Ver si hay notas en alguna asignatura
  const grades = propsNotas.studentGrades || [];
  const conNotas = grades.filter(g => g.periods && g.periods.length > 0);
  console.log('\nAsignaturas CON períodos:', conNotas.length);
  if (conNotas.length > 0) {
    console.log(JSON.stringify(conNotas[0], null, 2));
  }

  // ─── CLASS FILES: entrar a una asignatura para ver archivos individuales ─────
  console.log('\n========== CLASS FILES detalle asignatura BIOLOGÍA (id=3602) ==========');
  // Intentar rutas posibles para ver archivos individuales
  const routes = [
    '/class-files/3602',
    '/class-files?subject=3602',
    '/student/grades/3602',
  ];
  for (const route of routes) {
    try {
      const url = `https://colpadrerafaelgarciaherreros.edu.co/ovy${route}`;
      await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });
      const currentUrl = page.url();
      console.log(`\nRuta ${route} → ${currentUrl}`);
      const props = await page.evaluate(() => {
        const app = document.querySelector('#app');
        return app ? JSON.parse(app.dataset.page || '{}').props : {};
      });
      const keys = Object.keys(props);
      console.log('Props keys:', keys);
      if (keys.some(k => k.toLowerCase().includes('file') || k.toLowerCase().includes('media') || k.toLowerCase().includes('archive'))) {
        console.log(JSON.stringify(props, null, 2).substring(0, 2000));
      }
    } catch (e) {
      console.log(`Error en ${route}:`, e.message.substring(0, 100));
    }
  }

  await browser.close();
  console.log('\nInspección 2 completada.');
})();
