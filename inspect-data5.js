'use strict';

const { chromium } = require('playwright');
const sessionMgr   = require('./src/auth/session.manager');

(async () => {
  const storageState = await sessionMgr.loadSession('5320082');
  if (!storageState) { console.log('SIN SESION'); process.exit(1); }

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const context  = await browser.newContext({ storageState });
  const page     = await context.newPage();

  // ─── MENSAJES: esperar la fila de datos y extraer con innerText ─────────────
  console.log('\n========== MENSAJES — esperar rows y leer con innerText ==========');
  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/messages', { waitUntil: 'networkidle', timeout: 30000 });

  // Esperar que haya al menos 1 fila con datos en el tbody
  await page.waitForSelector('tbody tr td', { timeout: 15000 }).catch(() => {});

  const mensajesData = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('table.is-striped.is-hoverable tbody tr'));
    return rows.slice(0, 10).map(tr => {
      const tds = Array.from(tr.querySelectorAll('td'));
      return tds.map(td => td.innerText.trim());
    });
  });
  console.log('Filas mensajes (innerText):', JSON.stringify(mensajesData, null, 2));

  // ─── CLASS FILES: click en primera fila y capturar API ─────────────────────
  console.log('\n========== CLASS FILES — click en asignatura + API ==========');
  const fileApiCalls = [];
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/api/') && !url.includes('avatar') && !url.includes('notification') && !url.includes('message')) {
      try {
        const body = await response.text();
        fileApiCalls.push({ url, status: response.status(), body: body.substring(0, 2000) });
      } catch {}
    }
  });

  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/class-files', { waitUntil: 'networkidle', timeout: 30000 });

  // Click en la primera fila de la tabla (BIOLOGÍA)
  const firstRow = await page.$('table tbody tr');
  if (firstRow) {
    console.log('Haciendo click en primera fila...');
    await firstRow.click();
    await page.waitForTimeout(3000);
    // Capturar lo que aparece (modal/panel)
    const modalContent = await page.evaluate(() => {
      const modal = document.querySelector('.modal, .modal-card, [class*="panel"], [class*="aside"], [class*="sidebar"]');
      if (modal) return modal.innerText.substring(0, 500);
      return 'No se encontró modal';
    });
    console.log('Contenido modal/panel:', modalContent);
  }

  console.log('\nAPI calls capturadas después del click:');
  fileApiCalls.forEach(r => console.log(`  ${r.status} ${r.url}\n  ${r.body.substring(0, 800)}\n`));

  // ─── CLASS FILES: intentar rutas de API posibles ────────────────────────────
  console.log('\n========== CLASS FILES — probar API endpoints ==========');
  const apiEndpoints = [
    '/api/class-files/subject/3602',
    '/api/subjects/3602/files',
    '/api/subjects/3602/media',
    '/api/class-files?subject_id=3602',
    '/api/subjects/3602/class-files',
  ];
  for (const endpoint of apiEndpoints) {
    try {
      const url = `https://colpadrerafaelgarciaherreros.edu.co/ovy${endpoint}`;
      const resp = await page.request.get(url, { timeout: 5000 });
      const body = await resp.text();
      if (resp.status() === 200 && (body.startsWith('{') || body.startsWith('['))) {
        console.log(`✅ ${endpoint} [${resp.status()}]:\n${body.substring(0, 1000)}\n`);
      } else {
        console.log(`❌ ${endpoint} [${resp.status()}]`);
      }
    } catch (e) {
      console.log(`⚠️ ${endpoint}: ${e.message.substring(0, 60)}`);
    }
  }

  await browser.close();
  console.log('\nInspección 5 completada.');
})();
