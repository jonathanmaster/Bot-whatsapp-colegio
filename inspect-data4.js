'use strict';

const { chromium } = require('playwright');
const sessionMgr   = require('./src/auth/session.manager');

(async () => {
  const storageState = await sessionMgr.loadSession('5320082');
  if (!storageState) { console.log('SIN SESION'); process.exit(1); }

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const context  = await browser.newContext({ storageState });
  const page     = await context.newPage();

  // ─── MENSAJES: llamar API inbox directo ─────────────────────────────────────
  console.log('\n========== MENSAJES API INBOX ==========');
  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/messages', { waitUntil: 'networkidle', timeout: 30000 });

  // Llamar la API de inbox directamente desde el contexto autenticado
  const inboxResp = await page.request.get(
    'https://colpadrerafaelgarciaherreros.edu.co/ovy/api/user/messages/inbox'
  );
  const inboxBody = await inboxResp.text();
  console.log('Status:', inboxResp.status());
  console.log('Response (primeros 3000 chars):');
  console.log(inboxBody.substring(0, 3000));

  // ─── NOTAS: ver props.periods ────────────────────────────────────────────────
  console.log('\n========== NOTAS — props.periods ==========');
  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/student/grades', { waitUntil: 'networkidle', timeout: 30000 });
  const propsNotas = await page.evaluate(() => {
    const app = document.querySelector('#app');
    return app ? JSON.parse(app.dataset.page || '{}').props : {};
  });
  console.log('periods:', JSON.stringify(propsNotas.periods, null, 2));
  console.log('group:', JSON.stringify(propsNotas.group, null, 2));

  // ─── CLASS FILES: interceptar red al hacer click en asignatura ───────────────
  console.log('\n========== CLASS FILES — click en asignatura ==========');
  const classApiCalls = [];
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/api/') && !url.includes('avatar') && !url.includes('notification')) {
      try {
        const body = await response.text();
        classApiCalls.push({ url, status: response.status(), body: body.substring(0, 1500) });
      } catch {}
    }
  });

  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/class-files', { waitUntil: 'networkidle', timeout: 30000 });

  // Intentar hacer click en la primera asignatura
  const clicked = await page.evaluate(() => {
    // Buscar links que lleven a archivos de clase
    const links = Array.from(document.querySelectorAll('a[href*="class-files"], button, tr, .card, [class*="subject"]'));
    if (links.length > 0) {
      return links.slice(0, 5).map(l => ({
        tag: l.tagName,
        href: l.href || '',
        text: l.innerText?.substring(0, 80) || '',
        class: l.className?.substring(0, 80) || '',
      }));
    }
    return [];
  });
  console.log('Elementos clickeables:', JSON.stringify(clicked, null, 2));

  // Click en el primer link de archivos de clase
  const firstLink = await page.$('a[href*="class-files/"]');
  if (firstLink) {
    const href = await firstLink.getAttribute('href');
    console.log('\nSiguiendo link:', href);
    await page.goto(`https://colpadrerafaelgarciaherreros.edu.co${href}`, { waitUntil: 'networkidle', timeout: 30000 });
    const subProps = await page.evaluate(() => {
      const app = document.querySelector('#app');
      return app ? JSON.parse(app.dataset.page || '{}').props : {};
    });
    console.log('Subruta props keys:', Object.keys(subProps));
    console.log(JSON.stringify(subProps, null, 2).substring(0, 3000));
  } else {
    console.log('No se encontró link class-files/ directo.');
    // Revisar API calls capturadas después de cargar la página
    console.log('\nAPI calls en class-files:');
    classApiCalls.forEach(r => console.log(`  ${r.status} ${r.url}\n  ${r.body.substring(0, 300)}\n`));
  }

  await browser.close();
  console.log('\nInspección 4 completada.');
})();
