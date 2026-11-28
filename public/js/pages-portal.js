// Multi-School Portal: the first page, school search, per-school sign-in, "Create a New School", and the super administrator pages.
import { state, setLang, t, h, get, post, navigate, brand, langSwitch, svgIcon, field, input, select, toast, fail, load, empty, spinner, readImage, ApiError, errText,
  badge, fmtDate, confirmDialog, showSecret, modal } from './ui.js';

export const SCHOOL_TYPES = ['nursery', 'primary', 'nursery_primary', 'secondary_general', 'secondary_technical', 'vocational', 'higher_education', 'other'];
export const typeLabel = (v) => (v ? t(`stype.${v}`) : '—');
const initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const schoolMark = (s, size = 52) => (s.logo ? h('img', { class: 'school-logo', src: s.logo, alt: '', style: { width: `${size}px`, height: `${size}px` } })
  : h('div', { class: 'school-logo school-logo-ph', style: { width: `${size}px`, height: `${size}px` }, 'aria-hidden': 'true' }, initials(s.name)));
const signInError = (ex) => (ex.code === 'network' ? t('err.network') : ex.code === 'too_many_attempts' ? t('err.too_many_attempts') : ['school_pending', 'school_rejected', 'school_suspended'].includes(ex.code) ? errText(ex.code) : t('err.invalid_credentials'));

// ---------- First page ----------
export function portalPage(root) {
  const q = input({ type: 'search', placeholder: t('portal.search_placeholder'), 'aria-label': t('portal.search_label'), maxlength: 80, autocomplete: 'off' });
  const results = h('div', { class: 'portal-results', 'aria-live': 'polite' });
  let timer, seq = 0;
  const run = async () => {
    const v = q.value.trim(); const mine = ++seq;
    if (v.length < 2) { results.replaceChildren(v ? h('p', { class: 'small muted' }, t('portal.type_more')) : ''); return; }
    try {
      const list = await get(`/public/schools/search?q=${encodeURIComponent(v)}`);
      if (mine !== seq) return;
      results.replaceChildren(list.length ? h('ul', { class: 'school-list' }, list.map((s) => h('li', h('a', { class: 'school-row', href: `#/school/${encodeURIComponent(s.slug)}` },
        schoolMark(s, 44), h('div', { class: 'grow' }, h('strong', s.name), h('div', { class: 'small muted' }, [typeLabel(s.school_type), s.location, s.code].filter((x) => x && x !== '—').join(' · '))), svgIcon('check', 18)))))
        : h('p', { class: 'muted' }, t('portal.none_found')));
    } catch (ex) { results.replaceChildren(h('p', { class: 'error-text' }, ex.code === 'too_many_attempts' ? t('err.too_many_attempts') : t('err.network'))); }
  };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
  const ns = 'http://www.w3.org/2000/svg';
  const svg = (vb, inner, cls) => { const e = document.createElementNS(ns, 'svg'); e.setAttribute('viewBox', vb); e.setAttribute('aria-hidden', 'true'); if (cls) e.setAttribute('class', cls); e.innerHTML = inner; return e; };
  const schoolIcon = (plus) => svg('0 0 64 64', '<g fill="#fff"><path d="M32 8v10" stroke="#fff" stroke-width="2.5"/><path d="M32 8l9 3.5-9 3.5z"/><path d="M12 30l20-10 20 10v4H12z"/><rect x="14" y="36" width="36" height="16"/></g><g fill="currentColor"><rect x="18" y="40" width="5" height="5"/><rect x="29.5" y="40" width="5" height="5"/><rect x="41" y="40" width="5" height="5"/><rect x="18" y="47" width="5" height="5"/><rect x="41" y="47" width="5" height="5"/><path d="M28 52v-7h8v7z"/></g>' + (plus ? '<path d="M8 12h10M13 7v10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>' : ''), 'p2-ico-svg');
  const chevron = () => svg('0 0 24 24', '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>', 'p2-chev');
  const flagFr = () => svg('0 0 30 20', '<rect width="10" height="20" fill="#2447a8"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#e03a3e"/>', 'p2-flag');
  const flagEn = () => svg('0 0 30 20', '<rect width="30" height="20" fill="#27408b"/><path d="M0 0l30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0l30 20M30 0L0 20" stroke="#cf142b" stroke-width="1.6"/><path d="M15 0v20M0 10h30" stroke="#fff" stroke-width="6"/><path d="M15 0v20M0 10h30" stroke="#cf142b" stroke-width="3.4"/>', 'p2-flag');
  const langBtn = (code, flag) => h('button', { type: 'button', class: 'p2-lang-btn', 'aria-pressed': String(state.lang === code), onclick: () => { if (state.lang !== code) setLang(code); } }, flag, h('span', code.toUpperCase()));
  const goldWave = (cls, d) => svg('0 0 1000 200', `<defs><linearGradient id="gw${cls}" x1="0" x2="1"><stop offset="0" stop-color="#f6c744"/><stop offset="1" stop-color="#b98900"/></linearGradient></defs><path d="${d}" fill="none" stroke="url(#gw${cls})" stroke-width="5" stroke-linecap="round"/>`, `p2-wave ${cls}`);
  const searchIco = svg('0 0 24 24', '<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>', 'p2-search-ico');
  const findBtn = h('button', { type: 'submit', class: 'p2-btn p2-btn-blue' }, t('portal.find_btn'), chevron());
  root.replaceChildren(h('div', { class: 'p2' },
    h('div', { class: 'p2-photo', 'aria-hidden': 'true' }, h('img', { src: '/img/portal-photo.jpg', alt: '', width: 757, height: 408 })),
    goldWave('p2-wave-top', 'M0 195 C 330 195, 560 110, 800 0'),
    goldWave('p2-wave-bot', 'M0 175 C 260 95, 650 200, 1000 105'),
    h('header', { class: 'p2-head' },
      h('div', { class: 'p2-brand' }, h('img', { class: 'p2-emblem', src: '/img/portal-emblem.png', alt: '' }), h('span', { class: 'p2-sep' }),
        h('div', h('div', { class: 'p2-brand-name' }, 'JAO'), h('div', { class: 'p2-brand-sub' }, t('portal.brand_sub')))),
      h('div', { class: 'p2-lang', role: 'group', 'aria-label': t('common.language') }, langBtn('fr', flagFr()), h('span', { class: 'p2-lang-sep' }), langBtn('en', flagEn()))),
    h('main', { class: 'p2-main' },
      h('h1', { class: 'p2-title' }, h('span', t('portal.title1')), h('span', { class: 'p2-gold' }, t('portal.title2'))),
      h('p', { class: 'p2-sub' }, t('portal.subtitle')),
      h('div', { class: 'p2-cards' },
        h('section', { class: 'p2-card p2-card-blue' },
          h('div', { class: 'p2-card-top' }, h('div', { class: 'p2-ico p2-ico-blue' }, schoolIcon(false)), h('span', { class: 'p2-vline' }),
            h('div', h('h2', t('portal.enter_title')), h('p', t('portal.enter_text')))),
          h('form', { class: 'p2-search', role: 'search', onsubmit: (e) => { e.preventDefault(); clearTimeout(timer); run(); } }, searchIco, q, findBtn),
          results),
        h('section', { class: 'p2-card p2-card-green' },
          h('div', { class: 'p2-card-top' }, h('div', { class: 'p2-ico p2-ico-green' }, schoolIcon(true)), h('span', { class: 'p2-vline p2-vline-green' }),
            h('div', h('h2', t('portal.create_title')), h('p', t('portal.create_text')))),
          h('a', { class: 'p2-btn p2-btn-green', href: '#/register' }, svg('0 0 24 24', '<path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>', 'p2-plus'), t('portal.create_btn'), chevron())))),
    h('footer', { class: 'p2-foot' },
      h('div', { class: 'p2-foot-links' }, h('a', { href: '#/shops' }, t('portal.shop_foot')), h('span', { class: 'p2-foot-sep' }), h('a', { href: '#/super' }, t('portal.super_foot'))),
      h('div', { class: 'p2-foot-by' }, t('portal.by')),
      h('div', { class: 'p2-foot-secure' }, svg('0 0 24 24', '<path d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z" fill="currentColor"/><path d="M8.5 12l2.5 2.5 4.5-5" fill="none" stroke="#06214d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>', 'p2-shield'), t('portal.secure')))));
  q.focus({ preventScroll: true });
}

// ---------- Sign in (to one school, or as super administrator) ----------
export function signInPage(root, { slug, platform }, onDone) {
  const card = h('div', { class: 'auth-card' });
  root.replaceChildren(h('div', { class: 'auth-page' }, card));
  const email = input({ type: 'email', autocomplete: 'username', required: true }), pw = input({ type: 'password', autocomplete: 'current-password', required: true });
  const err = h('div', { class: 'error-text', role: 'alert' });
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t('auth.sign_in'));
  // Remembered on this device only: which school and which e-mail last signed in. The password is never stored.
  const memKey = 'jao_last_signin';
  const remembered = () => { try { const m = JSON.parse(localStorage.getItem(memKey) || 'null'); return m && !platform && m.slug === slug && m.email ? m : null; } catch { return null; } };
  const mem = remembered();
  if (mem) email.value = mem.email;
  const emailField = mem
    ? h('div', { class: 'remembered' }, h('p', { class: 'muted small' }, t('auth.signing_in_as')), h('strong', mem.email), ' ',
        h('a', { href: '#', onclick: (e) => { e.preventDefault(); try { localStorage.removeItem(memKey); } catch { /* ok */ } email.value = ''; emailField.replaceWith(field(t('auth.email'), email, { required: true })); email.focus(); } }, t('auth.not_you')))
    : field(t('auth.email'), email, { required: true });
  const form = (info) => h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    try {
      const r = await post('/auth/login', { email: email.value, password: pw.value, ...(platform ? { scope: 'platform' } : { school_slug: slug }) });
      state.user = r.user; state.csrf = r.csrf;
      if (!platform) { try { localStorage.setItem(memKey, JSON.stringify({ slug, email: email.value })); } catch { /* ok */ } }
      const me = await get('/auth/me'); state.school = me.school;
      if (r.user.role === 'school_admin') { try { state.school = { ...me.school, ...(await get('/settings/school')) }; } catch { /* ok */ } }
      onDone();
    } catch (ex) { err.textContent = signInError(ex); btn.disabled = false; }
  } }, emailField, field(t('auth.password'), pw, { required: true }), err, btn,
  h('p', { class: 'small muted', style: { marginTop: '1rem' } }, t('auth.forgot_help')),
  platform ? h('p', { class: 'small' }, h('a', { href: '#/super/recover' }, t('owner.forgot_link'))) : null,
  h('p', { style: { marginTop: '.5rem' } }, h('a', { href: '#/start' }, platform ? t('common.back') : t('portal.switch_school'))), info);
  if (platform) { card.replaceChildren(brand(), h('h1', { style: { textAlign: 'center' } }, t('portal.super_title')), h('p', { class: 'muted', style: { textAlign: 'center' } }, t('portal.super_text')), form()); email.focus(); return; }
  card.replaceChildren(spinner());
  get(`/public/schools/${encodeURIComponent(slug)}`).then((s) => {
    const head = h('div', { class: 'school-head' }, schoolMark(s, 64), h('h1', s.name), s.code ? h('div', { class: 'code-chip' }, s.code) : null, s.motto ? h('p', { class: 'muted' }, s.motto) : null);
    if (s.state && s.state !== 'active') { card.replaceChildren(head, h('div', { class: 'notice notice-gold' }, t(`portal.state_${s.state}`)), h('a', { class: 'btn btn-primary btn-block', href: '#/start' }, t('portal.switch_school'))); return; }
    card.replaceChildren(head, form()); (mem ? pw : email).focus();
  }).catch(() => card.replaceChildren(brand(), empty(t('portal.not_found'), t('portal.not_found_text'), h('a', { class: 'btn btn-primary', href: '#/start' }, t('portal.switch_school')))));
}

// ---------- Set a new password from a one-time reset link ----------
export function resetPasswordPage(root, token, onDone) {
  const card = h('div', { class: 'auth-card' }); root.replaceChildren(h('div', { class: 'auth-page' }, card)); card.replaceChildren(spinner());
  get(`/public/password-reset/${encodeURIComponent(token)}`).then((info) => {
    const pw = input({ type: 'password', required: true, autocomplete: 'new-password' }), pc = input({ type: 'password', required: true, autocomplete: 'new-password' });
    const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t('reset.save'));
    card.replaceChildren(brand(), h('h1', { style: { textAlign: 'center' } }, t('reset.title')), h('p', { class: 'muted', style: { textAlign: 'center' } }, t('reset.for', { school: info.school_name, email: info.email })),
      h('form', { onsubmit: async (e) => { e.preventDefault();
        if (pw.value !== pc.value) return toast(t('err.password_mismatch'), 'error');
        btn.disabled = true;
        try { await post(`/public/password-reset/${encodeURIComponent(token)}`, { password: pw.value, password_confirm: pc.value });
          card.replaceChildren(brand(), h('div', { class: 'success-ico' }, svgIcon('check', 34)), h('h1', { style: { textAlign: 'center' } }, t('reset.done')), h('p', { class: 'muted', style: { textAlign: 'center' } }, t('reset.done_text')),
            h('a', { class: 'btn btn-primary btn-block', href: '#/start' }, t('reset.go_signin')));
        } catch (ex) { fail(ex); btn.disabled = false; } } },
      field(t('reset.new_password'), pw, { required: true, hint: t('auth.password_rules') }), field(t('auth.confirm_password'), pc, { required: true }), btn));
  }).catch(() => card.replaceChildren(brand(), empty(t('reset.invalid'), t('reset.invalid_text'), h('a', { class: 'btn btn-primary', href: '#/start' }, t('portal.switch_school')))));
}
void 0;

// ---------- Create a New School ----------
export function registerPage(root) {
  const f = { school_name: input({ maxlength: 120, required: true }), school_type: select([['', t('portal.choose')], ...SCHOOL_TYPES.map((v) => [v, typeLabel(v)])], '', { required: true }),
    address: input({ maxlength: 200, required: true }), location: input({ maxlength: 120, required: true, placeholder: t('portal.location_ph') }), email: input({ type: 'email', required: true, maxlength: 200 }),
    phone: input({ type: 'tel', required: true, maxlength: 30 }), admin_name: input({ maxlength: 120, required: true, autocomplete: 'name' }), admin_email: input({ type: 'email', required: true, maxlength: 200, autocomplete: 'email' }),
    password: input({ type: 'password', required: true, autocomplete: 'new-password' }), password_confirm: input({ type: 'password', required: true, autocomplete: 'new-password' }) };
  let logo = null; const prev = h('div', { class: 'logo-prev' }, h('span', { class: 'small muted' }, t('portal.logo_none')));
  const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', 'aria-label': t('portal.logo'), onchange: async (e) => {
    try { logo = await readImage(e.target.files[0]); prev.replaceChildren(logo ? h('img', { src: logo, alt: '', style: { width: '72px', height: '72px', objectFit: 'contain' } }) : h('span', { class: 'small muted' }, t('portal.logo_none'))); } catch (ex) { logo = null; e.target.value = ''; fail(ex); } } });
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t('portal.register_btn'));
  const sec = (title, ...kids) => h('fieldset', { class: 'form-sec' }, h('legend', title), h('div', { class: 'form-grid' }, kids));
  const card = h('div', { class: 'auth-card auth-wide' });
  card.append(brand(), h('h1', { style: { textAlign: 'center' } }, t('portal.register_title')), h('p', { class: 'muted', style: { textAlign: 'center' } }, t('portal.register_text')),
    h('form', { novalidate: false, onsubmit: async (e) => {
      e.preventDefault();
      if (f.password.value !== f.password_confirm.value) return toast(t('err.password_mismatch'), 'error');
      btn.disabled = true;
      try {
        const r = await post('/public/register-school', { ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])), logo });
        card.replaceChildren(brand(), h('div', { class: 'success-ico' }, svgIcon('check', 34)), h('h1', { style: { textAlign: 'center' } }, t('portal.created_title')),
          h('p', { style: { textAlign: 'center' } }, t('portal.created_name', { name: r.school_name })), h('div', { class: 'code-chip big' }, r.school_code),
          h('p', { class: 'muted' }, t('portal.created_code_help')), h('div', { class: `notice ${r.state === 'pending' ? 'notice-gold' : 'notice-blue'}` }, t(r.state === 'pending' ? 'portal.created_pending' : 'portal.created_active')),
          h('a', { class: 'btn btn-primary btn-block', href: `#/school/${encodeURIComponent(r.slug)}` }, t('portal.go_signin')));
      } catch (ex) { fail(ex); btn.disabled = false; }
    } },
    sec(t('portal.sec_school'), field(t('portal.school_name'), f.school_name, { required: true }), field(t('portal.school_type'), f.school_type, { required: true }),
      field(t('portal.address'), f.address, { required: true }), field(t('portal.location'), f.location, { required: true }), field(t('portal.school_email'), f.email, { required: true }), field(t('portal.school_phone'), f.phone, { required: true }),
      field(t('portal.logo'), h('div', { class: 'logo-field' }, prev, file), { hint: t('portal.logo_hint') })),
    sec(t('portal.sec_admin'), field(t('portal.admin_name'), f.admin_name, { required: true }), field(t('portal.admin_email'), f.admin_email, { required: true }),
      field(t('auth.password'), f.password, { required: true, hint: t('auth.password_rules') }), field(t('auth.confirm_password'), f.password_confirm, { required: true })),
    btn, h('p', { style: { marginTop: '1rem' } }, h('a', { href: '#/start' }, t('common.back')))));
  root.replaceChildren(h('div', { class: 'auth-page' }, card));
}

// ---------- Super administrator ----------
const stat = (cls, icon, num, label) => h('div', { class: `stat ${cls}` }, svgIcon(icon, 34), h('div', h('div', { class: 'num' }, num), h('div', { class: 'lbl' }, label)));
const APPROVAL = { pending: 'gold', approved: 'green', rejected: 'red' };
function schoolState(s) { return s.approval !== 'approved' ? s.approval : s.status; }

export async function platformPage(ctx, view) {
  const stats = h('div', { class: 'grid grid-4' }), reqs = h('div'), schools = h('div');
  const filter = input({ type: 'search', placeholder: t('platform.filter'), 'aria-label': t('platform.filter') });
  let all = [];
  const showDetail = async (s) => {
    try {
      const d = await get(`/platform/schools/${s.id}`);
      modal({ title: d.name, body: h('div', h('div', { class: 'school-head', style: { flexDirection: 'row', gap: '1rem', textAlign: 'left' } }, schoolMark({ name: d.name, logo: d.logo }, 64), h('div', h('div', { class: 'code-chip' }, d.code), h('div', { style: { marginTop: '.3rem' } }, badge(t(`platform.state_${schoolState(d)}`), { active: 'green', suspended: 'red', pending: 'gold', rejected: 'red' }[schoolState(d)])))),
        h('dl', { class: 'detail-list' }, [[t('portal.school_type'), typeLabel(d.school_type)], [t('portal.address'), d.address || '—'], [t('portal.location'), d.location || '—'], [t('portal.school_email'), d.email || '—'], [t('portal.school_phone'), d.phone || '—'],
          [t('portal.admin_name'), d.admin ? d.admin.name : '—'], [t('portal.admin_email'), d.admin ? d.admin.email : '—'], [t('common.date'), fmtDate(d.created_at)],
          [t('platform.counts'), `${d.counts.students} ${t('nav.students').toLowerCase()} · ${d.counts.teachers} ${t('platform.teachers')} · ${d.counts.classes} ${t('nav.classes').toLowerCase()}`]].flatMap(([k, v]) => [h('dt', k), h('dd', v)])),
        h('p', { class: 'small muted' }, t('platform.privacy'))), actions: [{ label: t('common.close'), class: 'btn-primary', onclick: (c) => c() }] });
    } catch (e) { fail(e); }
  };
  const paintSchools = () => {
    const v = filter.value.trim().toLowerCase();
    const list = all.filter((s) => !v || `${s.name} ${s.code} ${s.location || ''}`.toLowerCase().includes(v));
    schools.replaceChildren(list.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'stack' }, h('thead', h('tr', h('th', t('portal.school_name')), h('th', t('portal.school_type')), h('th', t('portal.admin_name')), h('th', t('common.date')), h('th', t('form.status')), h('th', ''))),
      h('tbody', list.map((s) => h('tr', h('td', { 'data-label': t('portal.school_name') }, h('strong', s.name), h('div', { class: 'small muted' }, `${s.code} · ${s.location || ''}`)), h('td', { 'data-label': t('portal.school_type') }, typeLabel(s.school_type)),
        h('td', { 'data-label': t('portal.admin_name') }, s.admin_name || '—'), h('td', { 'data-label': t('common.date') }, fmtDate(s.created_at)),
        h('td', { 'data-label': t('form.status') }, badge(t(`platform.state_${schoolState(s)}`), { active: 'green', suspended: 'red', pending: 'gold', rejected: 'red' }[schoolState(s)])),
        h('td', { class: 'actions-cell' }, h('button', { class: 'btn btn-sm btn-ghost', onclick: () => showDetail(s) }, t('platform.view')),
          h('button', { class: 'btn btn-sm btn-ghost', onclick: async () => {
            if (!(await confirmDialog(t('platform.reset_confirm', { name: s.name }), t('platform.reset_pw')))) return;
            try { const x = await post(`/platform/schools/${s.id}/password-reset`); showSecret(t('platform.reset_ready'), [[t('portal.admin_name'), `${x.admin_name} (${x.admin_email})`], [t('platform.reset_link'), location.origin + x.path], [t('platform.reset_valid'), t('platform.reset_hours', { n: x.hours })]]); } catch (e) { fail(e); } } }, t('platform.reset_pw')),
          h('button', { class: 'btn btn-sm', onclick: async () => { const next = schoolState(s) === 'active' ? 'suspended' : 'active';
            if (next === 'suspended' && !(await confirmDialog(t('platform.suspend_confirm', { name: s.name }), t('platform.suspend')))) return;
            try { await post(`/platform/schools/${s.id}/status`, { status: next }); toast(t(next === 'active' ? 'platform.activated' : 'platform.suspended')); run(); } catch (e) { fail(e); } } }, schoolState(s) === 'active' ? t('platform.suspend') : t('platform.activate'))))))))
      : empty(t('platform.none'), ''));
  };
  const run = () => {
    get('/platform/stats').then((s) => stats.replaceChildren(stat('stat-blue', 'platform', s.schools, t('platform.schools')), stat('stat-green', 'check', s.active, t('platform.active')), stat('stat-red', 'close', s.suspended, t('platform.inactive')), stat('stat-gold', 'bell', s.pending_requests, t('platform.pending')))).catch(fail);
    load(reqs, () => get('/platform/requests'), (list) => list.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'stack' }, h('thead', h('tr', h('th', t('portal.school_name')), h('th', t('portal.admin_name')), h('th', t('auth.email')), h('th', t('form.status')), h('th', ''))),
      h('tbody', list.map((r) => h('tr', h('td', { 'data-label': t('portal.school_name') }, h('strong', r.school_name), h('div', { class: 'small muted' }, [r.school_code, typeLabel(r.school_type), r.location].filter((x) => x && x !== '—').join(' · '))), h('td', { 'data-label': t('portal.admin_name') }, r.admin_name),
        h('td', { 'data-label': t('auth.email') }, r.admin_email), h('td', { 'data-label': t('form.status') }, badge(t(`req.${r.status}`), APPROVAL[r.status])),
        h('td', { class: 'actions-cell' }, r.status === 'pending' ? [h('button', { class: 'btn btn-sm btn-primary', onclick: async () => { try { const x = await post(`/platform/requests/${r.id}/approve`);
            if (x.temporary_password) showSecret(t('platform.approved'), [[t('auth.email'), x.admin_email], [t('auth.temp_password'), x.temporary_password]]); else toast(t('platform.approved')); run(); } catch (e) { fail(e); } } }, t('platform.approve')),
          h('button', { class: 'btn btn-sm btn-ghost', onclick: async () => { if (await confirmDialog(t('platform.reject_confirm'), t('platform.reject'))) { try { await post(`/platform/requests/${r.id}/reject`); run(); } catch (e) { fail(e); } } } }, t('platform.reject'))] : null))))))
      : empty(t('platform.no_requests'), ''));
    get('/platform/schools').then((l) => { all = l; paintSchools(); }).catch((e) => schools.replaceChildren(h('p', { class: 'error-text' }, e instanceof ApiError ? errText(e.code) : t('err.generic'))));
  };
  filter.addEventListener('input', paintSchools);
  const name = input({ maxlength: 120 }), an = input({ maxlength: 120 }), ae = input({ type: 'email' });
  view.replaceChildren(h('div', { class: 'page-head' }, h('div', h('h1', t('nav.platform')), h('p', t('platform.subtitle')))), h('div', { class: 'notice notice-blue' }, t('platform.privacy')), stats,
    h('h2', { style: { marginTop: '1.5rem' } }, t('platform.requests')), reqs, h('h2', { style: { marginTop: '1.5rem' } }, t('platform.registered')), h('div', { style: { maxWidth: '360px', margin: '.5rem 0' } }, filter), schools,
    h('form', { class: 'card', style: { marginTop: '1.5rem' }, onsubmit: async (e) => { e.preventDefault(); try { const x = await post('/platform/schools', { school_name: name.value, admin_name: an.value, admin_email: ae.value });
      showSecret(t('platform.created'), [[t('portal.school_code'), x.school_code], [t('auth.email'), x.admin_email], [t('auth.temp_password'), x.temporary_password]]); name.value = an.value = ae.value = ''; run(); } catch (ex) { fail(ex); } } },
      h('h2', t('platform.create')), h('div', { class: 'form-grid' }, field(t('portal.school_name'), name, { required: true }), field(t('portal.admin_name'), an, { required: true }), field(t('auth.email'), ae, { required: true })), h('button', { class: 'btn btn-primary', type: 'submit' }, t('platform.create_btn'))));
  run();
}
void navigate;
