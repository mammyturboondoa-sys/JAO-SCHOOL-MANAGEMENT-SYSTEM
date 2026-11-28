// Adverts: the Super Administrator's management tab, and the banner shown to parents (and staff, if chosen).
import { t, h, get, post, put, del, field, input, select, toast, fail, load, empty, badge, modal, confirmDialog, readImage, fmtDate } from './ui.js';

// ---- Banner: always labelled as an advert. It shows for about 5 seconds, goes away, and comes back about 5 minutes later
// (for as long as the page stays open). Each appearance asks the server again, so an advert that has ended never comes back.
// It stays while the pointer is over it or one of its buttons has focus, so a click is never lost. ----
export const AD_SHOW_MS = 5000, AD_GAP_MS = 5 * 60 * 1000;
let lastShownAt = 0; // shared by every banner of this browser tab, so moving between tabs of the page does not bring it back early
export function adSlot() {
  const box = h('section', { class: 'ad-slot', 'aria-label': t('ad.label'), hidden: true });
  let hovering = false, first = true;
  box.addEventListener('mouseenter', () => { hovering = true; });
  box.addEventListener('mouseleave', () => { hovering = false; });
  const gone = () => !box.isConnected && !first; // the person moved to another page: stop the cycle
  const later = (fn, ms) => setTimeout(() => { if (!gone()) fn(); }, ms);
  const hide = () => {
    if (hovering || box.contains(document.activeElement)) return later(hide, 2000);   // do not take it away from under a hand
    box.hidden = true; later(show, AD_GAP_MS);
  };
  const show = () => {
    first = false;
    if (!box.isConnected) return;
    get('/ads').then((list) => {
      if (!box.isConnected) return;
      if (!Array.isArray(list) || !list.length) { box.hidden = true; return later(show, AD_GAP_MS); }
      box.replaceChildren(...list.map((a) => h('article', { class: 'ad-card' },
        h('span', { class: 'ad-label' }, t('ad.label')),
        a.image ? h('img', { class: 'ad-img', src: a.image, alt: '', loading: 'lazy' }) : null,
        h('div', { class: 'ad-text' }, h('strong', a.title), a.body ? h('p', a.body) : null,
          a.has_link ? h('button', { class: 'btn btn-sm btn-gold', type: 'button', onclick: async () => {
            try { const r = await post(`/ads/${a.id}/click`); if (r.url) window.open(r.url, '_blank', 'noopener,noreferrer'); } catch { /* the advert may have just ended */ }
          } }, t('ad.learn_more')) : null))));
      box.hidden = false; lastShownAt = Date.now(); later(hide, AD_SHOW_MS);
    }).catch(() => { later(show, AD_GAP_MS); }); // an advert must never get in the way of the page
  };
  // First appearance as soon as the page is on screen, unless one was shown less than 5 minutes ago.
  setTimeout(show, lastShownAt ? Math.max(0, AD_GAP_MS - (Date.now() - lastShownAt)) : 0);
  return box;
}

// ---- Super Administrator: create, edit, switch off, delete ----
export async function adsTab(body) {
  const draw = () => load(body, async () => ({ ads: await get('/platform/ads'), schools: (await get('/platform/schools')).filter((s) => s.approval === 'approved') }), ({ ads, schools }) => h('div',
    h('div', { class: 'notice notice-blue' }, t('ad.how')),
    h('div', { class: 'actions', style: { margin: '1rem 0' } }, h('button', { class: 'btn btn-primary', onclick: () => adForm(null, schools, draw) }, `+ ${t('ad.new')}`)),
    ads.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'stack' },
      h('thead', h('tr', [t('ad.title'), t('ad.audience'), t('ad.school'), t('ad.dates'), t('ad.status'), t('ad.views'), t('ad.clicks'), ''].map((x) => h('th', x)))),
      h('tbody', ads.map((a) => h('tr',
        h('td', { 'data-label': t('ad.title') }, h('strong', a.title), a.link_url ? h('div', { class: 'small muted' }, new URL(a.link_url).hostname) : null),
        h('td', { 'data-label': t('ad.audience') }, t(`ad.aud_${a.audience}`)),
        h('td', { 'data-label': t('ad.school') }, a.school_name || t('ad.all_schools')),
        h('td', { 'data-label': t('ad.dates') }, a.starts_on || a.ends_on ? `${a.starts_on ? fmtDate(a.starts_on) : '…'} → ${a.ends_on ? fmtDate(a.ends_on) : '…'}` : '—'),
        h('td', { 'data-label': t('ad.status') }, a.live ? badge(t('ad.live'), 'green') : badge(a.active ? t('ad.scheduled') : t('ad.off'), 'gold')),
        h('td', { 'data-label': t('ad.views') }, String(a.views)), h('td', { 'data-label': t('ad.clicks') }, String(a.clicks)),
        h('td', { class: 'actions-cell' }, h('button', { class: 'btn btn-sm', onclick: () => adForm(a, schools, draw) }, t('common.edit')),
          h('button', { class: 'btn btn-sm btn-ghost', onclick: async () => { if (await confirmDialog(t('ad.delete_confirm'), t('common.delete'))) { try { await del(`/platform/ads/${a.id}`); toast(t('ad.deleted')); draw(); } catch (e) { fail(e); } } } }, t('common.delete')))))))) : empty(t('ad.none'), t('ad.none_help'))));
  await draw();
}

function adForm(ad, schools, done) {
  const title = input({ value: ad ? ad.title : '', maxlength: 120 }), text = h('textarea', { class: 'input', rows: 3, maxlength: 600 }, ad ? ad.body || '' : '');
  const link = input({ type: 'url', value: ad ? ad.link_url || '' : '', placeholder: 'https://…', maxlength: 500 });
  const aud = select([['parents', t('ad.aud_parents')], ['staff', t('ad.aud_staff')], ['all', t('ad.aud_all')]], ad ? ad.audience : 'parents');
  const sch = select([['', t('ad.all_schools')], ...schools.map((s) => [String(s.id), s.name])], ad && ad.school_id ? String(ad.school_id) : '');
  const from = input({ type: 'date', value: ad ? ad.starts_on || '' : '' }), to = input({ type: 'date', value: ad ? ad.ends_on || '' : '' });
  const active = h('input', { type: 'checkbox', checked: ad ? ad.active : true });
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
  const drop = h('input', { type: 'checkbox' });
  modal({ title: ad ? t('ad.edit') : t('ad.new'), body: h('form', { onsubmit: (e) => e.preventDefault() },
    field(t('ad.title'), title, { required: true }), field(t('ad.text'), text), field(t('ad.link'), link, { hint: t('ad.link_hint') }),
    field(t('ad.image'), file, { hint: t('ad.image_hint') }), ad && ad.has_image ? h('label', { class: 'check-row' }, drop, ` ${t('ad.remove_image')}`) : null,
    field(t('ad.audience'), aud, { required: true, hint: t('ad.aud_hint') }), field(t('ad.school'), sch, { required: true }), field(t('ad.from'), from), field(t('ad.to'), to),
    h('label', { class: 'check-row' }, active, ` ${t('ad.active')}`)),
  actions: [{ label: t('common.cancel'), class: 'btn-ghost', onclick: (c) => c() }, { label: t('common.save'), class: 'btn-primary', onclick: async (c) => {
    try {
      const img = await readImage(file.files[0]);
      const data = { title: title.value, body: text.value, link_url: link.value, audience: aud.value, school_id: sch.value || null, starts_on: from.value, ends_on: to.value, active: active.checked };
      if (img) data.image = img; if (drop.checked) data.remove_image = true;
      if (ad) await put(`/platform/ads/${ad.id}`, data); else await post('/platform/ads', data);
      toast(t('common.saved')); c(); done();
    } catch (e) { fail(e); }
  } }] });
}
