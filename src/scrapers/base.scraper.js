'use strict';

/**
 * base.scraper.js
 * Clase base para todos los scrapers de OVY (Inertia.js / Vue 3).
 *
 * OVY es una SPA Inertia.js: los datos de cada página vienen en
 * el atributo JSON `data-page` del elemento `#app`, disponible
 * inmediatamente después de la navegación (sin necesidad de esperar
 * elementos DOM específicos).
 *
 * Todos los scrapers hijos deben:
 *  1. Extender BaseScraper
 *  2. Implementar scrape(page, parametros) → datos
 *  3. Definir this.section con la ruta relativa real (e.g. '/student/grades')
 */

const { chromium } = require('playwright');
const sessionMgr   = require('../auth/session.manager');
const settings     = require('../../config/settings');

const OVY_BASE = settings.ovy.baseUrl;
const TIMEOUT  = settings.ovy.timeout;

class BaseScraper {
  constructor(section) {
    this.section = section;
    this.name    = this.constructor.name;
  }

  /**
   * Punto de entrada público.
   * @param {string} whatsappNumber
   * @param {object} [parametros={}]
   * @returns {{ ok: boolean, data?: any, error?: string }}
   */
  async run(whatsappNumber, parametros = {}) {
    const storageState = await sessionMgr.loadSession(whatsappNumber);
    if (!storageState) return { ok: false, error: 'SESSION_EXPIRED' };

    let browser = null;
    try {
      browser = await chromium.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
        ],
      });

      const context = await browser.newContext({
        storageState,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        viewport:  { width: 1280, height: 800 },
      });

      const page = await context.newPage();

      const targetUrl = `${OVY_BASE}${this.section}`;
      console.log(`[${this.name}] Navegando a ${targetUrl}`);
      await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 30000 });

      if (page.url().includes('/login')) {
        await sessionMgr.deleteSession(whatsappNumber);
        return { ok: false, error: 'SESSION_EXPIRED' };
      }

      const data = await this.scrape(page, parametros);
      await sessionMgr.refreshSession(whatsappNumber);

      return { ok: true, data };

    } catch (err) {
      console.error(`[${this.name}] Error:`, err.message);
      if (err.message.includes('Timeout') || err.message.includes('timeout'))
        return { ok: false, error: 'TIMEOUT' };
      return { ok: false, error: 'SCRAPE_ERROR', detail: err.message };
    } finally {
      if (browser) await browser.close();
    }
  }

  /** Implementar en cada scraper hijo. */
  async scrape(page, parametros) {
    throw new Error(`${this.name} debe implementar scrape()`);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /**
   * Extrae el objeto `props` de la página Inertia.js actual.
   * Es la forma principal de obtener datos en OVY.
   * @returns {object} props del componente Inertia actual
   */
  async getInertiaProps(page) {
    return page.evaluate(() => {
      const app = document.querySelector('#app');
      if (!app) return {};
      try {
        const data = JSON.parse(app.dataset.page || '{}');
        return data.props || {};
      } catch { return {}; }
    });
  }

  /**
   * Extrae filas de una tabla HTML como arrays de strings.
   * Útil para las pocas secciones que renderizan tablas reales.
   */
  async tableRows(page, tableSelector) {
    try {
      await page.waitForSelector(tableSelector, { timeout: TIMEOUT });
      return await page.$$eval(`${tableSelector} tr`, (rows) =>
        rows.map((row) =>
          Array.from(row.querySelectorAll('td, th')).map((cell) => cell.textContent.trim())
        ).filter((row) => row.length > 0)
      );
    } catch {
      return [];
    }
  }

  /** Espera un selector y retorna su texto, o null si no aparece. */
  async safeText(page, selector) {
    try {
      await page.waitForSelector(selector, { timeout: TIMEOUT });
      return (await page.textContent(selector)).trim();
    } catch {
      return null;
    }
  }
}

module.exports = BaseScraper;
