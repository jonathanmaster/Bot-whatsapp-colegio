'use strict';

/**
 * perfil.scraper.js
 * Ruta real: /profile
 * Datos:     props.student — objeto con todos los datos del estudiante
 *            props.guardians — acudientes
 */

const BaseScraper = require('./base.scraper');

class PerfilScraper extends BaseScraper {
  constructor() { super('/profile'); }

  async scrape(page) {
    const props = await this.getInertiaProps(page);

    // Los datos del estudiante vienen en props.student o props.User
    const s = props.student || props.User;
    if (!s) return { perfil: null };

    const perfil = {
      nombre:    [s.pnombre, s.snombre, s.papellido, s.sapellido].filter(Boolean).join(' ') ||
                 s.name || s.full_name_reverse || null,
      documento: s.documento || s.document || null,
      grado:     s.name_degree
        ? (s.name_degree.split('/')[1]?.trim() || s.group_name || null)
        : (s.group_name || null),
      jornada:   s.name_degree?.includes('MAÑANA') ? 'Mañana'
               : s.name_degree?.includes('TARDE')  ? 'Tarde' : null,
      sede:      s.name_degree?.includes('SEDE')
        ? s.name_degree.split('/').find(p => p.includes('SEDE'))?.trim() || null
        : null,
      email:     s.institutional_email || s.email || null,
      celular:   s.celular || s.telefono || null,
      direccion: s.direccion || null,
    };

    // Acudiente
    const acudiente = (props.guardians || [])[0];
    if (acudiente) {
      perfil.acudiente = `${acudiente.first_name} ${acudiente.last_name}`.trim();
      perfil.celularAcudiente = acudiente.mobile || null;
    }

    // Quitar campos nulos
    Object.keys(perfil).forEach((k) => { if (!perfil[k]) delete perfil[k]; });

    return { perfil };
  }
}

module.exports = new PerfilScraper();
