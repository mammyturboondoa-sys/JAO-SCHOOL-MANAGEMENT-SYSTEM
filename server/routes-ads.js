'use strict';
// Adverts. The Super Administrator creates them (/platform/ads); parents (and, if chosen, school staff) see them
// clearly labelled "Ad". Students never see adverts. Only counts of views and clicks are kept, never who.
const S = require('./security');

const OWNER = ['platform_owner'];
const SEE = ['parent', 'school_admin', 'teacher'];
const AUDIENCES = ['parents', 'staff', 'all'];
const MAX_IMAGE = 600 * 1024;
const today = () => new Date().toISOString().slice(0, 10);

module.exports = function (app) {
  const { h, route } = app;

  // Only https:// links; anything else (javascript:, data:, http:) is refused.
  const cleanUrl = (v) => {
    const u = S.str(v, 500); if (!u) return null;
    let p; try { p = new URL(u); } catch { throw S.bad('invalid_link'); }
    if (p.protocol !== 'https:') throw S.bad('invalid_link');
    return p.toString();
  };
  const cleanDate = (v) => { const d = S.str(v, 10); if (!d) return null; if (!S.isDate(d)) throw S.bad('invalid_date'); return d; };
  const readImage = (b64) => {
    if (typeof b64 !== 'string') throw S.bad('invalid_image');
    const buf = Buffer.from(b64.replace(/^data:[^,]*,/, ''), 'base64');
    if (!buf.length || buf.length > MAX_IMAGE) throw S.bad('image_too_large');
    const mime = S.sniffImage(buf); if (!mime) throw S.bad('invalid_image_type');
    return { buf, mime };
  };
  const view = (a) => ({ id: a.id, title: a.title, body: a.body, link_url: a.link_url, audience: a.audience, school_id: a.target_school_id, school_name: a.school_name || null,
    starts_on: a.starts_on, ends_on: a.ends_on, active: !!a.active, views: a.views, clicks: a.clicks, has_image: !!a.image_mime, image: a.image_mime ? `/api/public/ad-image/${a.id}` : null,
    live: !!a.active && (!a.starts_on || a.starts_on <= today()) && (!a.ends_on || a.ends_on >= today()), created_at: a.created_at });
  const COLS = 'a.id, a.title, a.body, a.link_url, a.image_mime, a.audience, a.target_school_id, a.starts_on, a.ends_on, a.active, a.views, a.clicks, a.created_at, s.name AS school_name';

  async function fields(c, partial) {
    const b = c.body, out = {};
    const title = S.req(b.title, 'title_required', 120);
    out.title = title; out.body = S.str(b.body, 600) || null;
    out.link_url = cleanUrl(b.link_url);
    if (!AUDIENCES.includes(b.audience)) throw S.bad('invalid_audience');
    out.audience = b.audience;
    out.starts_on = cleanDate(b.starts_on); out.ends_on = cleanDate(b.ends_on);
    if (out.starts_on && out.ends_on && out.starts_on > out.ends_on) throw S.bad('term_dates_order');
    if (b.school_id === null || b.school_id === undefined || b.school_id === '') out.school_id = null;
    else { const sid = S.toInt(b.school_id); if (sid === null || !await h.get('SELECT 1 FROM schools WHERE id = ?', sid)) throw S.bad('invalid_school'); out.school_id = sid; }
    out.active = b.active === false || b.active === 0 ? 0 : 1;
    void partial; return out;
  }

  // ---------------- Super Administrator ----------------
  route('GET', '/platform/ads', OWNER, async () =>
    (await h.all(`SELECT ${COLS} FROM platform_ads a LEFT JOIN schools s ON s.id = a.target_school_id ORDER BY a.id DESC`)).map(view));

  route('POST', '/platform/ads', OWNER, async (c) => {
    const f = await fields(c); const img = c.body.image ? readImage(c.body.image) : null;
    const id = await h.insert('INSERT INTO platform_ads (title, body, link_url, image_mime, image_data, audience, target_school_id, starts_on, ends_on, active, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      f.title, f.body, f.link_url, img ? img.mime : null, img ? img.buf : null, f.audience, f.school_id, f.starts_on, f.ends_on, f.active, c.user.id);
    await h.audit(null, c.user.id, 'ad_created', `ad:${id}`, { audience: f.audience, school_id: f.school_id });
    return { id };
  }).bodyLimit = 2 * 1024 * 1024;

  route('PUT', '/platform/ads/:id', OWNER, async (c) => {
    const id = S.toInt(c.params.id); const old = id === null ? null : await h.get('SELECT id FROM platform_ads WHERE id = ?', id);
    if (!old) throw S.notFound();
    const f = await fields(c);
    await h.run("UPDATE platform_ads SET title = ?, body = ?, link_url = ?, audience = ?, target_school_id = ?, starts_on = ?, ends_on = ?, active = ?, updated_at = datetime('now') WHERE id = ?",
      f.title, f.body, f.link_url, f.audience, f.school_id, f.starts_on, f.ends_on, f.active, id);
    if (c.body.remove_image) await h.run('UPDATE platform_ads SET image_mime = NULL, image_data = NULL WHERE id = ?', id);
    else if (c.body.image) { const img = readImage(c.body.image); await h.run('UPDATE platform_ads SET image_mime = ?, image_data = ? WHERE id = ?', img.mime, img.buf, id); }
    await h.audit(null, c.user.id, 'ad_updated', `ad:${id}`);
    return { ok: true };
  }).bodyLimit = 2 * 1024 * 1024;

  route('DELETE', '/platform/ads/:id', OWNER, async (c) => {
    const id = S.toInt(c.params.id); const r = id === null ? { changes: 0 } : await h.run('DELETE FROM platform_ads WHERE id = ?', id);
    if (!r.changes) throw S.notFound();
    await h.audit(null, c.user.id, 'ad_deleted', `ad:${id}`);
    return { ok: true };
  });

  // ---------------- What people see ----------------
  // Live adverts for the signed-in person: right audience, right school, inside its dates, switched on. Students get none.
  const liveFor = async (user, schoolId) => {
    const audiences = user.role === 'parent' ? ['parents', 'all'] : ['staff', 'all'];
    return await h.all(`SELECT a.id, a.title, a.body, a.link_url, a.image_mime FROM platform_ads a
      WHERE a.active = 1 AND a.audience IN (${audiences.map(() => '?').join(',')}) AND (a.target_school_id IS NULL OR a.target_school_id = ?)
        AND (a.starts_on IS NULL OR a.starts_on <= ?) AND (a.ends_on IS NULL OR a.ends_on >= ?) ORDER BY a.id DESC`, ...audiences, schoolId, today(), today());
  };
  route('GET', '/ads', SEE, async (c) => {
    const list = (await liveFor(c.user, c.schoolId)).slice(0, 3);
    for (const a of list) await h.run('UPDATE platform_ads SET views = views + 1 WHERE id = ?', a.id);
    return list.map((a) => ({ id: a.id, title: a.title, body: a.body, has_link: !!a.link_url, image: a.image_mime ? `/api/public/ad-image/${a.id}` : null }));
  });
  // A click is counted, and the link is returned only for adverts this person is allowed to see.
  route('POST', '/ads/:id/click', SEE, async (c) => {
    const id = S.toInt(c.params.id); const mine = id === null ? null : (await liveFor(c.user, c.schoolId)).find((a) => a.id === id);
    if (!mine) throw S.notFound();
    await h.run('UPDATE platform_ads SET clicks = clicks + 1 WHERE id = ?', id);
    return { url: mine.link_url || null };
  });
  // Advert pictures are shown on pages people are signed in to, but the file itself is not secret; only live adverts are served.
  route('GET', '/public/ad-image/:id', 'public', async (c) => {
    const id = S.toInt(c.params.id);
    const a = id === null ? null : await h.get(`SELECT image_mime, image_data FROM platform_ads WHERE id = ? AND active = 1 AND image_mime IS NOT NULL
      AND (starts_on IS NULL OR starts_on <= ?) AND (ends_on IS NULL OR ends_on >= ?)`, id, today(), today());
    if (!a) throw S.notFound();
    return { __raw: true, body: Buffer.from(a.image_data), headers: { 'Content-Type': a.image_mime, 'Cache-Control': 'public, max-age=300', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' } };
  });
};
