'use strict';

/**
 * ovy.login.js
 * Inicia sesión en el portal OVY (Inertia.js / Vue 3 + Bulma CSS).
 *
 * Flujo:
 *  1. Navegar a /login
 *  2. Seleccionar "Estudiante" en el <select> de tipo de usuario
 *  3. Llenar usuario (N° de documento) y contraseña
 *  4. Click en submit
 *  5. Verificar redirect a /home
 *  6. Extraer nombre del estudiante desde props Inertia
 *  7. Guardar storageState en Redis
 */

const { chromium } = require('playwright');
const sessionMgr   = require('./session.manager');
const settings     = require('../../config/settings');

const OVY_LOGIN_URL = `${settings.ovy.baseUrl}/login`;
const OVY_HOME_URL  = `${settings.ovy.baseUrl}/home`;

// ── Selectores reales (inspeccionados el 2026-02-26) ─────────────────────────
const SELECTORS = {
  userTypeSelect: 'select',                    // <select> sin name/id — Bulma .select wrapper
  usernameInput:  'input[name="email"]',       // campo "N° de Identificación / Email"
  passwordInput:  'input[type="password"]',
  submitButton:   'button[type="submit"]',     // "Iniciar sesión"
  errorMessage:   '.notification',             // .notification.is-info con mensaje de error
};

/**
 * Realiza el login en el portal OVY.
 * @param {string} username       N° de documento del estudiante
 * @param {string} password       Contraseña
 * @param {string} whatsappNumber Número WhatsApp para indexar la sesión en Redis
 * @returns {{ success: boolean, error?: string, studentName?: string }}
 */
async function loginToOvy(username, password, whatsappNumber) {
  let browser = null;

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
      ],
    });

    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport:  { width: 1280, height: 800 },
    });

    const page = await context.newPage();

    // ── 1. Navegar a login ─────────────────────────────────────────────────
    console.log(`[OvyLogin] Navegando a ${OVY_LOGIN_URL}`);
    await page.goto(OVY_LOGIN_URL, { waitUntil: 'networkidle', timeout: 30000 });

    // ── 2. Seleccionar tipo "Estudiante" ───────────────────────────────────
    // El <select> no tiene name ni id; Bulma lo envuelve en <span class="select is-fullwidth">
    await page.waitForSelector(SELECTORS.userTypeSelect, { timeout: settings.ovy.timeout });
    await page.selectOption(SELECTORS.userTypeSelect, { value: 'estudiante' });
    await page.waitForTimeout(300);

    // ── 3. Llenar credenciales ─────────────────────────────────────────────
    await page.click(SELECTORS.usernameInput);
    await page.keyboard.type(username, { delay: 40 });

    await page.click(SELECTORS.passwordInput);
    await page.keyboard.type(password, { delay: 40 });

    await page.waitForTimeout(300);

    // ── 4. Submit ──────────────────────────────────────────────────────────
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {}),
      page.click(SELECTORS.submitButton),
    ]);

    await page.waitForTimeout(2000);

    // ── 5. Verificar resultado ─────────────────────────────────────────────
    const currentUrl = page.url();

    if (currentUrl.includes('/login')) {
      // Leer mensaje de error del portal
      const errorText = await page.$eval(SELECTORS.errorMessage,
        (el) => el.textContent.trim()
      ).catch(() => null);

      const msg = errorText || 'Usuario o contraseña incorrectos.';
      return { success: false, error: msg.includes('coinciden') ? 'Usuario o contraseña incorrectos.' : msg };
    }

    // ── 6. Extraer nombre del estudiante desde Inertia props ───────────────
    let studentName = null;
    try {
      const inertiaData = await page.evaluate(() => {
        const app = document.querySelector('#app');
        return app ? JSON.parse(app.dataset.page || 'null') : null;
      });
      const user = inertiaData?.props?.user || inertiaData?.props?.User;
      if (user) {
        studentName = user.name || user.firstname || user.full_name_reverse ||
          `${user.pnombre || ''} ${user.papellido || ''}`.trim() || null;
      }
    } catch {
      // No crítico
    }

    // ── 7. Guardar sesión en Redis ─────────────────────────────────────────
    const storageState = await context.storageState();
    await sessionMgr.saveSession(whatsappNumber, storageState);

    console.log(`[OvyLogin] Login exitoso para ${username} — ${studentName || 'nombre no disponible'}`);
    return { success: true, studentName };

  } catch (err) {
    console.error(`[OvyLogin] Error durante el login:`, err.message);
    return { success: false, error: 'Error al conectar con el portal OVY. Intenta más tarde.' };
  } finally {
    if (browser) await browser.close();
  }
}

/**
 * Verifica si una sesión guardada en Redis sigue siendo válida
 * navegando al dashboard de OVY.
 */
async function validateSession(whatsappNumber) {
  const storageState = await sessionMgr.loadSession(whatsappNumber);
  if (!storageState) return false;

  let browser = null;
  try {
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'] });
    const context = await browser.newContext({ storageState });
    const page    = await context.newPage();

    await page.goto(OVY_HOME_URL, { waitUntil: 'networkidle', timeout: 20000 });

    const isValid = !page.url().includes('/login');
    if (isValid) await sessionMgr.refreshSession(whatsappNumber);

    return isValid;
  } catch (err) {
    console.error(`[OvyLogin] Error al validar sesión de ${whatsappNumber}:`, err.message);
    return false;
  } finally {
    if (browser) await browser.close();
  }
}

module.exports = { loginToOvy, validateSession };
