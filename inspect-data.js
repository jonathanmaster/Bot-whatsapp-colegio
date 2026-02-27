'use strict';

const { chromium } = require('playwright');
const sessionMgr   = require('./src/auth/session.manager');

(async () => {
  const storageState = await sessionMgr.loadSession('5320082');
  if (!storageState) { console.log('SIN SESION — haz login primero'); process.exit(1); }

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const context  = await browser.newContext({ storageState });
  const page     = await context.newPage();

  // ─── MENSAJES ───────────────────────────────────────────────────────────────
  console.log('\n========== MENSAJES ==========');
  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/messages', { waitUntil: 'networkidle', timeout: 30000 });
  const propsMsg = await page.evaluate(() => {
    const app = document.querySelector('#app');
    return app ? JSON.parse(app.dataset.page || '{}').props : {};
  });
  console.log('Props keys:', Object.keys(propsMsg));
  // Mostrar primeros 3000 chars del JSON completo
  const msgStr = JSON.stringify(propsMsg, null, 2);
  console.log(msgStr.substring(0, 3000));

  // ─── NOTAS ──────────────────────────────────────────────────────────────────
  console.log('\n========== NOTAS (1 asignatura) ==========');
  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/student/grades', { waitUntil: 'networkidle', timeout: 30000 });
  const propsNotas = await page.evaluate(() => {
    const app = document.querySelector('#app');
    return app ? JSON.parse(app.dataset.page || '{}').props : {};
  });
  // Mostrar la primera asignatura completa para ver estructura de periods/notas
  const grades = propsNotas.studentGrades || [];
  console.log('Total asignaturas:', grades.length);
  if (grades.length > 0) {
    console.log('Primera asignatura completa:');
    console.log(JSON.stringify(grades[0], null, 2));
    if (grades.length > 1) {
      console.log('Segunda asignatura:');
      console.log(JSON.stringify(grades[1], null, 2));
    }
  }

  // ─── CLASS FILES ────────────────────────────────────────────────────────────
  console.log('\n========== CLASS FILES ==========');
  await page.goto('https://colpadrerafaelgarciaherreros.edu.co/ovy/class-files', { waitUntil: 'networkidle', timeout: 30000 });
  const propsFiles = await page.evaluate(() => {
    const app = document.querySelector('#app');
    return app ? JSON.parse(app.dataset.page || '{}').props : {};
  });
  console.log('Props keys:', Object.keys(propsFiles));
  const subjects = propsFiles.studentGrades || [];
  console.log('Total asignaturas:', subjects.length);
  // Mostrar primera asignatura con sus archivos completos
  if (subjects.length > 0) {
    console.log('Primera asignatura completa:');
    console.log(JSON.stringify(subjects[0], null, 2).substring(0, 3000));
  }

  await browser.close();
  console.log('\nInspección completada.');
})();
