'use strict';

const { chromium } = require('playwright');
const sessionMgr   = require('./src/auth/session.manager');

(async () => {
  const storageState = await sessionMgr.loadSession('5320082');
  if (!storageState) { console.log('SIN SESION'); process.exit(1); }

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const context  = await browser.newContext({ storageState });
  const page     = await context.newPage();

  // ─── MENSAJES: interceptar requests de red para encontrar la API ─────────────
  console.log('\n========== MENSAJES — interceptar red ==========');

  // Capturar todas las respuestas de red
  const apiResponses = [];
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/api/') || url.includes('message') || url.includes('inbox')) {
      try {
        const body = await response.text();
        if (body.length < 5000) {
          apiResponses.push({ url, status: response.status(), body: body.substring(0, 500) });
        }
      } catch {}
    }
  });

  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/messages', { waitUntil: 'networkidle', timeout: 30000 });

  console.log('API responses capturadas:');
  apiResponses.forEach(r => console.log(`  ${r.status} ${r.url}\n  ${r.body}\n`));

  // Ver el HTML de la página para entender la estructura
  const msgHTML = await page.evaluate(() => {
    // Buscar tablas y su contenido
    const tables = Array.from(document.querySelectorAll('table'));
    return tables.map(t => ({
      html: t.outerHTML.substring(0, 500),
      rows: t.querySelectorAll('tr').length,
    }));
  });
  console.log('\nTablas en /messages:', msgHTML.length);
  msgHTML.forEach((t, i) => console.log(`Tabla ${i}: ${t.rows} filas\n${t.html}\n`));

  // Ver texto visible de la página
  const pageText = await page.evaluate(() => document.body.innerText.substring(0, 1000));
  console.log('\nTexto visible /messages:\n', pageText);

  // ─── MENSAJES: buscar en el HTML elementos con mensaje/inbox ─────────────────
  const inboxEls = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('[class*="message"], [class*="inbox"], [class*="mail"], .notification, article, .card'));
    return items.slice(0, 5).map(el => ({
      tag: el.tagName,
      class: el.className.substring(0, 100),
      text: el.innerText.substring(0, 200),
    }));
  });
  console.log('\nElementos tipo inbox:', JSON.stringify(inboxEls, null, 2));

  // ─── NOTAS: ver los periods completos con label ──────────────────────────────
  console.log('\n========== NOTAS — estructura completa de periods ==========');
  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/student/grades', { waitUntil: 'networkidle', timeout: 30000 });
  const propsNotas = await page.evaluate(() => {
    const app = document.querySelector('#app');
    return app ? JSON.parse(app.dataset.page || '{}').props : {};
  });

  const grades = propsNotas.studentGrades || [];
  const conNotas = grades.filter(g => g.periods && g.periods.length > 0);
  console.log('Asignaturas con notas:', conNotas.length);
  // Mostrar las primeras 3 completas
  conNotas.slice(0, 3).forEach(s => {
    console.log(`\n--- ${s.name} ---`);
    console.log(JSON.stringify(s.periods, null, 2));
  });

  // Ver si hay algún campo periods_info o similar en props
  console.log('\nOtros props de notas:', Object.keys(propsNotas).filter(k => k !== 'studentGrades' && k !== 'errors' && k !== 'Ovy' && k !== 'VPK' && k !== 'User' && k !== 'flash'));

  // ─── CLASS FILES: interceptar API calls ─────────────────────────────────────
  console.log('\n========== CLASS FILES — API calls ==========');
  const fileApiResponses = [];
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('class-file') || url.includes('media') || url.includes('file')) {
      try {
        const body = await response.text();
        if (body.length < 8000 && body.startsWith('{') || body.startsWith('[')) {
          fileApiResponses.push({ url, status: response.status(), body: body.substring(0, 1000) });
        }
      } catch {}
    }
  });

  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/class-files', { waitUntil: 'networkidle', timeout: 30000 });
  console.log('\nAPI file responses:');
  fileApiResponses.forEach(r => console.log(`  ${r.status} ${r.url}\n  ${r.body}\n`));

  // Intentar la API directamente
  const apiFilesUrl = 'https://colpadrerafaelgarciaherreros.edu.co/ovy/api/class-files/3602';
  try {
    const resp = await page.request.get(apiFilesUrl);
    const body = await resp.text();
    console.log('\nAPI /api/class-files/3602:', body.substring(0, 1000));
  } catch (e) {
    console.log('Error API files:', e.message.substring(0, 100));
  }

  await browser.close();
  console.log('\nInspección 3 completada.');
})();
