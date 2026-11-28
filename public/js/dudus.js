// DOUDOUS²: floating chat button + panel. Answers come from the server (approved knowledge only).
import { state, t, h, get, post, del, svgIcon, toast, ApiError, errText } from './ui.js';

export function mountDudus(host, { mode, slug }) {
  if (!host) return;
  let panel = null, aiConfigured = false, actionArea = null;
  const fab = h('button', { class: 'chat-fab', 'aria-label': t('dudus.open'), 'aria-expanded': 'false', title: 'Open DOUDOUS² AI assistant', onclick: toggle }, h('span', { class: 'chat-fab-orbit', 'aria-hidden': 'true' }), svgIcon('robot', 30), h('span', { class: 'chat-fab-spark', 'aria-hidden': 'true' }));
  host.replaceChildren(fab);

  function bubble(role, text) { return h('div', { class: `msg ${role === 'user' ? 'user' : 'bot'}` }, text); }

  async function toggle() {
    if (panel) { panel.remove(); panel = null; fab.setAttribute('aria-expanded', 'false'); return; }
    fab.setAttribute('aria-expanded', 'true');
    const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite' });
    const msg = h('input', { type: 'text', maxlength: '1000', placeholder: t('dudus.placeholder'), 'aria-label': t('dudus.placeholder') });
    const send = h('button', { class: 'btn btn-primary', type: 'submit' }, t('dudus.send'));
    const status = h('div', { class: 'chat-note' });
    const clear = h('button', { class: 'icon-btn', style: { color: '#fff', width: '36px', height: '36px' }, title: t('dudus.clear'), 'aria-label': t('dudus.clear'), hidden: mode !== 'private', onclick: async () => {
      try { await del('/dudus/history'); log.replaceChildren(greeting()); } catch { toast(t('err.generic'), 'error'); } } }, svgIcon('close', 18));
    const greeting = () => h('div', { class: 'msg bot' }, t('dudus.greeting'), mode === 'private' ? '' : '');
    const isAdmin = mode === 'private' && state.user && state.user.role === 'school_admin';
    const chips = h('div', { style: { display: 'flex', gap: '.4rem', flexWrap: 'wrap', padding: '0 .9rem .6rem', background: 'var(--bg)' } },
      (mode === 'public' ? ['dudus.q_shop', 'dudus.q_hist'] : isAdmin ? ['dudus.q_register', 'dudus.q_grades', 'dudus.q_academic', 'dudus.q_stock'] : ['dudus.q_report', 'dudus.q_shop', 'dudus.q_hist'])
        .map((k) => h('button', { class: 'btn btn-sm', type: 'button', onclick: () => ask(t(k)) }, t(k))),
      ...(isAdmin ? [h('button', { class: 'btn btn-sm btn-primary', type: 'button', onclick: () => showActionForm('student_registration') }, t('dudus.action_register')), h('button', { class: 'btn btn-sm btn-primary', type: 'button', onclick: () => showActionForm('parent_message') }, t('dudus.action_parent_message'))] : []));
    actionArea = h('div', { class: 'dudus-action-area', style: { padding: '0 .9rem .7rem', background: 'var(--bg)' } });
    async function showActionForm(action) {
      if (!isAdmin || !actionArea) return;
      const title = action === 'student_registration' ? t('dudus.action_register') : t('dudus.action_parent_message');
      const field = (label, name, type = 'text', required = true) => h('label', { style: { display: 'grid', gap: '.2rem', margin: '.35rem 0', fontSize: '.85rem' } }, label,
        h('input', { name, type, required, maxlength: '2000', style: { width: '100%', minHeight: '38px', padding: '.45rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--surface)', color: 'var(--text)' } }));
      const selectField = (label, name, options) => h('label', { style: { display: 'grid', gap: '.2rem', margin: '.35rem 0', fontSize: '.85rem' } }, label,
        h('select', { name, required: true, style: { width: '100%', minHeight: '38px', padding: '.4rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--surface)', color: 'var(--text)' } }, ...options.map((o) => h('option', { value: o.value }, o.label))));
      const form = h('form', { style: { border: '1px solid var(--border)', borderRadius: '10px', padding: '.7rem', marginTop: '.3rem' } });
      form.append(h('strong', title));
      let classes = [];
      if (action === 'student_registration') {
        const [years, rows] = await Promise.all([get('/academic-years'), get('/classes')]); classes = rows.filter((c) => c.active);
        const activeYears = years.filter((y) => y.active !== false);
        form.append(field('Student full name', 'full_name'), field('Date of birth', 'dob', 'date'), field('Enrollment date', 'enrolled_on', 'date'));
        form.append(selectField('Academic year', 'year_id', activeYears.map((y) => ({ value: y.id, label: y.name }))));
        form.append(selectField('Class', 'class_id', []));
        form.append(selectField('Gender', 'gender', [{ value: '', label: 'Not specified' }, ...['female', 'male', 'other'].map((v) => ({ value: v, label: v }))]));
        form.append(h('strong', { style: { display: 'block', marginTop: '.6rem' } }, 'Primary guardian (required)'));
        form.append(field('Guardian full name', 'guardian_name'), field('Relationship', 'guardian_relationship'), field('Guardian phone', 'guardian_phone', 'tel'), field('Guardian email (optional)', 'guardian_email', 'email', false), field('Guardian address (optional)', 'guardian_address', 'text', false));
        const yearSelect = form.querySelector('[name="year_id"]'), clsSelect = form.querySelector('[name="class_id"]');
        const filterClasses = () => { const chosen = classes.filter((c) => String(c.year_id) === yearSelect.value); clsSelect.replaceChildren(...chosen.map((c) => h('option', { value: c.id }, c.label || `${c.name} ${c.section || ''}`.trim()))); };
        yearSelect.addEventListener('change', filterClasses); filterClasses();
        if (!activeYears.length || !classes.length) { form.append(h('p', { class: 'chat-note' }, 'Create an academic year and an active class before registering a student.')); }
      } else {
        form.append(field(t('dudus.subject'), 'subject'));
        const audience = h('select', { name: 'audience', required: true, style: { width: '100%', minHeight: '38px', margin: '.25rem 0', padding: '.4rem' } }, h('option', { value: 'all_parents' }, t('dudus.all_parents')), h('option', { value: 'class_parents' }, t('dudus.class_parents')));
        form.append(h('label', { style: { display: 'grid', gap: '.2rem', margin: '.35rem 0', fontSize: '.85rem' } }, t('dudus.audience'), audience));
        classes = (await get('/classes')).filter((c) => c.active);
        const classField = selectField('Class', 'class_id', classes.map((c) => ({ value: c.id, label: c.label || `${c.name} ${c.section || ''}`.trim() })));
        const classSelect = classField.querySelector('select');
        form.append(classField); classField.hidden = true; classSelect.required = false;
        audience.addEventListener('change', () => { classField.hidden = audience.value !== 'class_parents'; classSelect.required = audience.value === 'class_parents'; });
        form.append(h('label', { style: { display: 'grid', gap: '.2rem', margin: '.35rem 0', fontSize: '.85rem' } }, t('dudus.message'), h('textarea', { name: 'message', required: true, maxlength: '2000', rows: '4', style: { width: '100%', padding: '.45rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--surface)', color: 'var(--text)' } })));
      }
      const result = h('div', { class: 'chat-note', style: { whiteSpace: 'pre-wrap', marginTop: '.5rem' } });
      const submit = h('button', { class: 'btn btn-primary btn-sm', type: 'submit' }, t('dudus.prepare_preview'));
      const close = h('button', { class: 'btn btn-sm', type: 'button', onclick: () => actionArea.replaceChildren() }, t('common.cancel'));
      form.append(h('div', { style: { display: 'flex', gap: '.4rem', marginTop: '.5rem' } }, submit, close), result);
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault(); submit.disabled = true; result.textContent = t('common.loading');
        const values = Object.fromEntries(new FormData(form).entries());
        try {
          const response = await post('/dudus/action-preview', { action, ...values });
          const preview = response.preview || {};
          result.textContent = `${response.message}\n\n${Object.entries(preview).filter(([, v]) => v !== null && v !== '').map(([k, v]) => `${k.replaceAll('_', ' ')}: ${v}`).join('\n')}`;
          submit.hidden = true;
          const confirm = h('button', { class: 'btn btn-gold btn-sm', type: 'button' }, action === 'student_registration' ? 'Confirm registration' : 'Confirm and send');
          confirm.addEventListener('click', async () => {
            if (!window.confirm(action === 'student_registration' ? 'Create this student in JAO now?' : 'Send this message to the selected parent accounts now?')) return;
            confirm.disabled = true; result.textContent += '\n\nProcessing…';
            try {
              const done = await post('/dudus/action-commit', { confirmation_token: response.confirmation_token });
              result.textContent += `\n${done.message}${done.student_code ? `\nStudent ID: ${done.student_code}` : ''}`;
              confirm.remove();
            } catch (e) { result.textContent += `\n${e instanceof ApiError ? errText(e.code) : t('err.generic')}`; confirm.disabled = false; }
          });
          form.append(confirm);
        } catch (e) {
          result.textContent = e instanceof ApiError ? errText(e.code) : t('err.generic');
          submit.disabled = false;
        }
      });
      actionArea.replaceChildren(form);
    }

    async function ask(text, retryNode) {
      text = text.trim(); if (!text) return;
      if (!retryNode) log.append(bubble('user', text));
      msg.value = ''; send.disabled = true;
      const wait = h('div', { class: 'msg bot', 'aria-busy': 'true' }, t('dudus.thinking'));
      log.append(wait); log.scrollTop = log.scrollHeight;
      try {
        const r = mode === 'public' ? await post(`/public/dudus/${encodeURIComponent(slug)}`, { message: text, language: state.lang }) : await post('/dudus/chat', { message: text, language: state.lang });
        wait.replaceWith(bubble('bot', r.text));
      } catch (e) {
        const text2 = e instanceof ApiError ? (e.status === 429 ? t('err.too_many_attempts') : errText(e.code)) : t('err.generic');
        wait.replaceWith(h('div', { class: 'msg bot' }, text2, h('div', h('button', { class: 'btn btn-sm', style: { marginTop: '.4rem' }, onclick: (ev) => { ev.target.closest('.msg').remove(); ask(text, true); } }, t('common.retry')))));
      }
      send.disabled = false; log.scrollTop = log.scrollHeight; msg.focus();
    }
    panel = h('section', { class: 'chat', 'aria-label': 'DOUDOUS²' },
      h('div', { class: 'chat-head' }, h('div', { class: 'dudus-avatar', 'aria-hidden': 'true' }, svgIcon('robot', 25), h('span', { class: 'dudus-avatar-glow' })), h('div', { class: 'dudus-brand' }, h('strong', 'DOUDOUS²'), h('span', 'Your JAO smart assistant')), h('span', { class: 'dudus-live-pill' }, h('i'), 'AI ASSISTANT'), clear, h('button', { class: 'icon-btn', style: { color: '#fff', width: '36px', height: '36px' }, 'aria-label': t('common.close'), onclick: toggle }, svgIcon('close', 18))),
      log, chips, h('form', { class: 'chat-form', onsubmit: (e) => { e.preventDefault(); ask(msg.value); } }, msg, send),
      actionArea, status, h('div', { class: 'chat-note' }, t('dudus.disclaimer')));
    host.append(panel);
    log.append(greeting());
    msg.focus();
    if (mode === 'private') {
      let st = null;
      try {
        const [hist, statusData] = await Promise.all([get('/dudus/history'), get('/dudus/status')]);
        st = statusData;
        aiConfigured = st.ai_configured;
        hist.forEach((m) => log.append(bubble(m.role, m.content)));
        log.scrollTop = log.scrollHeight;
      } catch { /* history is optional */ }
      const activeProviders = st?.providers ? Object.entries(st.providers).filter(([, enabled]) => enabled).map(([name]) => name) : [];
      status.textContent = aiConfigured ? `${t('dudus.mode_ai')}${activeProviders.length ? ` (${activeProviders.join(' + ')})` : ''}` : t('dudus.mode_kb');
    } else status.textContent = t('dudus.mode_public');
  }
}
