'use strict';

const { chromium } = require('playwright');
const sessionMgr   = require('./src/auth/session.manager');

(async () => {
  const storageState = await sessionMgr.loadSession('5320082');
  if (!storageState) { console.log('SIN SESION'); process.exit(1); }

  const browser = await chromium.launch({ headless: false, args: ['--no-sandbox', '--disable-gpu'] });
  const context  = await browser.newContext({ storageState });
  const page     = await context.newPage();

  // Capturar TODAS las peticiones de red
  const allCalls = [];
  page.on('response', async (response) => {
    const url = response.url();
    if (!url.includes('font-awesome') && !url.includes('.css') && !url.includes('.js') &&
        !url.includes('avatar') && !url.includes('.jpg') && !url.includes('.png')) {
      try {
        const body = await response.text();
        allCalls.push({ url, status: response.status(), isJson: body.startsWith('{') || body.startsWith('['), body: body.substring(0, 2000) });
      } catch {}
    }
  });

  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/class-files', { waitUntil: 'networkidle', timeout: 30000 });

  // Eliminar overlay de notificaciones
  await page.evaluate(() => {
    document.querySelectorAll('.notifications, .notification-overlay, [class*="snackbar"]').forEach(el => el.remove());
  });

  // Obtener el HTML del source de la tabla para ver qué hace el botón
  const tableHtml = await page.evaluate(() => {
    const table = document.querySelector('table');
    return table ? table.outerHTML.substring(0, 5000) : 'no table';
  });
  console.log('=== TABLE HTML ===');
  console.log(tableHtml);

  // Intentar click en el botón con JS force
  console.log('\n=== CLICK EN BOTÓN (JS force) ===');
  await page.evaluate(() => {
    const btn = document.querySelector('table tbody tr button.button.has-tooltip');
    if (btn) {
      console.log('Botón encontrado:', btn.outerHTML);
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    }
  });
  await page.waitForTimeout(3000);

  // Ver qué cambió en el DOM
  const afterClick = await page.evaluate(() => {
    const modal = document.querySelector('.modal.is-active, .b-modal');
    const newContent = Array.from(document.querySelectorAll('.card, article, .file-item, [class*="media-item"], [class*="file"]')).slice(0, 5).map(el => ({
      class: el.className.substring(0, 80),
      text: el.innerText.substring(0, 200),
    }));
    return { modal: modal ? modal.outerHTML.substring(0, 2000) : null, newContent };
  });
  console.log('\n=== DESPUÉS DEL CLICK ===');
  console.log(JSON.stringify(afterClick, null, 2));

  // Ver API calls que ocurrieron
  const newApiCalls = allCalls.filter(c => c.isJson);
  console.log('\n=== API CALLS JSON ===');
  newApiCalls.forEach(c => console.log(`${c.status} ${c.url}\n${c.body.substring(0, 1000)}\n`));

  // Si hay alguna call que parezca files, mostrarla
  const fileCalls = allCalls.filter(c => c.url.includes('media') || c.url.includes('file') || c.url.includes('subject'));
  console.log('\n=== CALLS RELACIONADAS A ARCHIVOS ===');
  fileCalls.forEach(c => console.log(`${c.status} ${c.url}\n${c.body.substring(0, 500)}\n`));

  await page.waitForTimeout(2000);
  await browser.close();
  console.log('\nInspección 7 completada.');
})();
