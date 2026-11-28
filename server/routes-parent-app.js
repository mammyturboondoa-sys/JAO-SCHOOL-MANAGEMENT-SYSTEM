'use strict';
// JAO Parent Door install link. The school administrator asks for the link of the SEPARATE Parent Door app
// (hosted at JAO_PARENT_APP_URL). The link only carries the school code (which parents already need to sign in).
// It always points to Parent Door, never to this School Management app.
const S = require('./security');

module.exports = function (app) {
  const { route, env } = app;
  route('GET', '/parent-app/link', ['school_admin'], async (c) => {
    const base = String(env.JAO_PARENT_APP_URL || '').trim().replace(/\/+$/, '');
    let ok = false;
    try { const u = new URL(base); ok = u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1'; } catch { ok = false; }
    if (!ok) return { configured: false, school_code: c.school.code, school_name: c.school.name };
    const link = `${base}/install?school=${encodeURIComponent(c.school.code || '')}`;
    return { configured: true, link, school_code: c.school.code, school_name: c.school.name };
  });
};
