'use strict';

const { chromium } = require('playwright');
const sessionMgr   = require('./src/auth/session.manager');

(async () => {
  const storageState = await sessionMgr.loadSession('5320082');
  if (!storageState) { console.log('SIN SESION'); process.exit(1); }

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const context  = await browser.newContext({ storageState });
  const page     = await context.newPage();

  // ─── CLASS FILES: forzar click con JS + capturar API ─────────────────────────
  console.log('\n========== CLASS FILES — forzar click + API ==========');
  const fileApiCalls = [];
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/api/') && !url.includes('avatar') && !url.includes('notification')) {
      try {
        const body = await response.text();
        if (body.length < 20000) {
          fileApiCalls.push({ url, status: response.status(), body: body.substring(0, 3000) });
        }
      } catch {}
    }
  });

  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/class-files', { waitUntil: 'networkidle', timeout: 30000 });

  // Descartar el overlay de notificaciones vía JS
  await page.evaluate(() => {
    const overlay = document.querySelector('.notifications, [class*="notification"]');
    if (overlay) overlay.remove();
    // También remover cualquier modal abierto
    document.querySelectorAll('.modal.is-active, .modal-overlay').forEach(el => el.remove());
  });

  // Obtener el href de los links en la tabla si existen, o usar JS click en la fila
  const tableInfo = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('table tbody tr'));
    return rows.slice(0, 3).map(row => ({
      text: row.innerText.trim().substring(0, 100),
      links: Array.from(row.querySelectorAll('a')).map(a => a.href),
      buttons: Array.from(row.querySelectorAll('button')).map(b => ({
        text: b.innerText.trim(),
        onclick: b.getAttribute('onclick') || '',
        attrs: Array.from(b.attributes).map(a => `${a.name}="${a.value}"`).join(' '),
      })),
      clickable: row.style?.cursor === 'pointer' || row.getAttribute('@click') || '',
    }));
  });
  console.log('Tabla info:', JSON.stringify(tableInfo, null, 2));

  // Forzar click JS en la primera fila
  console.log('\nForzando click JS en primera fila...');
  await page.evaluate(() => {
    const firstRow = document.querySelector('table tbody tr');
    if (firstRow) firstRow.click();
  });
  await page.waitForTimeout(3000);

  // Ver qué apareció
  const afterClick = await page.evaluate(() => {
    const modal = document.querySelector('.modal.is-active, .modal-card, .panel, aside');
    const visible = document.querySelectorAll('[style*="display: block"], [class*="is-active"]');
    return {
      modal: modal ? modal.innerText.substring(0, 500) : null,
      visibleEls: Array.from(visible).slice(0, 3).map(el => ({
        tag: el.tagName,
        class: el.className.substring(0, 80),
        text: el.innerText.substring(0, 100),
      })),
    };
  });
  console.log('Después del click:', JSON.stringify(afterClick, null, 2));

  console.log('\nAPI calls después del click:');
  fileApiCalls.forEach(r => {
    if (r.url.includes('/api/')) {
      console.log(`  ${r.status} ${r.url}`);
      if (r.body.startsWith('{') || r.body.startsWith('[')) {
        console.log('  ', r.body.substring(0, 1000));
      }
    }
  });

  // ─── Intentar llamadas API con el CSRF token ─────────────────────────────────
  console.log('\n========== Probar endpoints con CSRF token ==========');
  const csrf = await page.evaluate(() => {
    const app = document.querySelector('#app');
    if (!app) return null;
    try { return JSON.parse(app.dataset.page || '{}').props?.csrfToken || null; } catch { return null; }
  });
  console.log('CSRF Token:', csrf?.substring(0, 20) + '...');

  // Probar API con POST (puede necesitar CSRF)
  const testEndpoints = [
    { method: 'GET',  url: '/api/class-files/subject/3602/files' },
    { method: 'GET',  url: '/api/subjects/3602/medias' },
    { method: 'GET',  url: '/api/class-files/subjects/3602' },
    { method: 'POST', url: '/api/class-files/3602' },
  ];

  for (const { method, url } of testEndpoints) {
    try {
      const fullUrl = `https://colpadrerafaelgarciaherreros.edu.co/ovy${url}`;
      const opts = {
        headers: csrf ? { 'X-CSRF-TOKEN': csrf, 'Accept': 'application/json' } : {},
        timeout: 5000,
      };
      const resp = method === 'POST'
        ? await page.request.post(fullUrl, opts)
        : await page.request.get(fullUrl, opts);
      const body = await resp.text();
      const isJson = body.trim().startsWith('{') || body.trim().startsWith('[');
      console.log(`${method} ${url} [${resp.status()}] ${isJson ? '→ JSON' : '→ HTML'}`);
      if (isJson) console.log('  ', body.substring(0, 500));
    } catch (e) {
      console.log(`${method} ${url}: ${e.message.substring(0, 60)}`);
    }
  }

  await browser.close();
  console.log('\nInspección 6 completada.');
})();
