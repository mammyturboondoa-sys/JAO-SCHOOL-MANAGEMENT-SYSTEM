// School clubs: administrator creates clubs and places students in them; teachers can view; parents see their child's clubs (pages-parents.js).
import { state, t, h, get, post, put, del, load, field, input, select, textarea, toast, fail, modal, badge, empty } from './ui.js';
import { DICT } from './i18n.js';
const add = (k, en, fr) => { DICT.en[k] = en; DICT.fr[k] = fr; };
add('nav.clubs', 'Clubs', 'Clubs'); add('pa.t_clubs', 'Clubs', 'Clubs');
add('cl.sub', 'School clubs and the students who belong to each one.', 'Les clubs de l’école et les élèves de chaque club.');
add('cl.new', 'New club', 'Nouveau club'); add('cl.name_en', 'Club name (English)', 'Nom du club (anglais)'); add('cl.name_fr', 'Club name (French)', 'Nom du club (français)');
add('cl.desc', 'Description', 'Description'); add('cl.patron', 'Teacher in charge', 'Enseignant responsable'); add('cl.members', 'members', 'membres'); add('cl.open', 'Open', 'Ouvrir');
add('cl.back', '← All clubs', '← Tous les clubs'); add('cl.add', 'Add students', 'Ajouter des élèves'); add('cl.search', 'Search a student by name or code', 'Chercher un élève par nom ou matricule');
add('cl.add_sel', 'Add selected', 'Ajouter la sélection'); add('cl.added', '{n} student(s) added.', '{n} élève(s) ajouté(s).'); add('cl.remove', 'Remove', 'Retirer'); add('cl.none', 'No students in this club yet.', 'Aucun élève dans ce club pour le moment.');
add('cl.role', 'Role', 'Rôle'); add('cl.student', 'Student', 'Élève'); add('cl.class', 'Class', 'Classe'); add('cl.joined', 'Joined', 'Inscrit le'); add('cl.delete', 'Delete club', 'Supprimer le club');
add('cl.delete_q', 'Delete this club and its membership list?', 'Supprimer ce club et sa liste de membres ?'); add('cl.inactive', 'Inactive', 'Inactif'); add('cl.mine_none', 'This student is not in any club yet.', 'Cet élève n’est dans aucun club pour le moment.');
['member:Member:Membre', 'president:President:Président(e)', 'vice_president:Vice-president:Vice-président(e)', 'secretary:Secretary:Secrétaire', 'treasurer:Treasurer:Trésorier(ère)'].forEach((x) => { const [k, en, fr] = x.split(':'); add(`cl.r_${k}`, en, fr); });
const ROLES = ['member', 'president', 'vice_president', 'secretary', 'treasurer'];
const nm = (x) => (state.lang === 'fr' ? x.name_fr : x.name_en);
const done = (c) => c();

export async function clubsPage(ctx, view) {
  const isAdmin = state.user.role === 'school_admin';
  const body = h('div');
  view.replaceChildren(h('div', { class: 'page-head' }, h('div', h('h1', t('nav.clubs')), h('p', t('cl.sub'))), isAdmin ? h('button', { class: 'btn btn-primary', onclick: () => editClub(null, draw) }, t('cl.new')) : null), body);
  const draw = () => load(body, () => get('/clubs'), (rows) => h('div', { class: 'grid' }, rows.map((k) => h('article', { class: 'card' },
    h('h3', nm(k)), k.active ? null : badge(t('cl.inactive')), h('p', { class: 'muted' }, k.description || ''), k.patron ? h('p', { class: 'small' }, k.patron) : null,
    h('p', h('strong', String(k.members)), ' ', t('cl.members')),
    h('div', { class: 'row-actions' }, h('button', { class: 'btn btn-primary', onclick: () => clubDetail(body, k.id, draw, isAdmin) }, t('cl.open')), isAdmin ? h('button', { class: 'btn btn-ghost', onclick: () => editClub(k, draw) }, '✎') : null)))));
  draw();
}

function editClub(k, refresh) {
  const en = input({ value: k ? k.name_en : '', required: true, maxlength: 120 }), fr = input({ value: k ? k.name_fr : '', maxlength: 120 }), desc = textarea({ maxlength: 400 }), pat = input({ value: k && k.patron || '', maxlength: 120 });
  desc.value = (k && k.description) || '';
  const active = h('input', { type: 'checkbox', checked: !k || !!k.active });
  const acts = [{ label: t('common.cancel'), class: 'btn-ghost', onclick: done }];
  if (k) acts.unshift({ label: t('cl.delete'), class: 'btn-ghost', onclick: (c) => { if (!confirm(t('cl.delete_q'))) return; del(`/clubs/${k.id}`).then(() => { c(); refresh(); }).catch(fail); } });
  acts.push({ label: t('common.save'), class: 'btn-primary', onclick: async (c) => { try { const b = { name_en: en.value, name_fr: fr.value, description: desc.value, patron: pat.value, active: active.checked }; if (k) await put(`/clubs/${k.id}`, b); else await post('/clubs', b); c(); refresh(); } catch (e) { fail(e); } } });
  modal({ title: k ? nm(k) : t('cl.new'), body: h('div', field(t('cl.name_en'), en, { required: true }), field(t('cl.name_fr'), fr), field(t('cl.desc'), desc), field(t('cl.patron'), pat), k ? h('label', active, ' ', t('pf.active') !== 'pf.active' ? t('pf.active') : 'Active') : null), actions: acts });
}

function clubDetail(body, id, back, isAdmin) {
  const draw = () => load(body, () => get(`/clubs/${id}/members`), ({ club, members }) => h('div',
    h('button', { class: 'btn btn-ghost', onclick: back }, t('cl.back')), h('h2', nm(club)), h('p', { class: 'muted' }, club.description || ''),
    isAdmin ? h('p', h('button', { class: 'btn btn-primary', onclick: () => addStudents(id, draw) }, t('cl.add'))) : null,
    members.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'stack' }, h('thead', h('tr', [t('cl.student'), t('cl.class'), t('cl.role'), t('cl.joined'), ''].map((x) => h('th', x)))),
      h('tbody', members.map((m) => h('tr', h('td', { 'data-label': t('cl.student') }, m.full_name, h('div', { class: 'small muted' }, m.student_code)), h('td', { 'data-label': t('cl.class') }, m.class_label || '—'),
        h('td', { 'data-label': t('cl.role') }, isAdmin ? select(ROLES.map((r) => [r, t(`cl.r_${r}`)]), m.role, { onchange: (e) => put(`/clubs/${id}/members/${m.student_id}`, { role: e.target.value }).catch(fail) }) : t(`cl.r_${m.role}`)),
        h('td', { 'data-label': t('cl.joined') }, m.joined_on), h('td', isAdmin ? h('button', { class: 'btn btn-ghost', onclick: () => del(`/clubs/${id}/members/${m.student_id}`).then(draw).catch(fail) }, t('cl.remove')) : null)))))) : empty(t('cl.none'))));
  draw();
}

function addStudents(id, refresh) {
  const q = input({ placeholder: t('cl.search'), 'aria-label': t('cl.search') }), list = h('div', { class: 'stack-list', style: { maxHeight: '45vh', overflow: 'auto', marginTop: '.6rem' } }), picked = new Set();
  const search = async () => { try { const r = await get(`/students?status=active&page_size=40&q=${encodeURIComponent(q.value.trim())}`); list.replaceChildren(...(r.rows || r.items || []).map((s) => h('label', { style: { display: 'flex', gap: '.6rem', padding: '.4rem 0', alignItems: 'center' } }, h('input', { type: 'checkbox', checked: picked.has(s.id), onchange: (e) => (e.target.checked ? picked.add(s.id) : picked.delete(s.id)) }), h('span', `${s.full_name} · ${s.class_label || ''} · ${s.student_code}`)))); } catch (e) { fail(e); } };
  let tm; q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(search, 250); }); search();
  modal({ title: t('cl.add'), wide: true, body: h('div', q, list), actions: [{ label: t('common.cancel'), class: 'btn-ghost', onclick: done }, { label: t('cl.add_sel'), class: 'btn-primary', onclick: async (c) => { if (!picked.size) return; try { const r = await post(`/clubs/${id}/members`, { student_ids: [...picked] }); toast(t('cl.added', { n: r.added })); c(); refresh(); } catch (e) { fail(e); } } }] });
}

export const parentClubs = (body, cur, kid) => load(body, () => get(`/clubs/mine?student_id=${cur}`), (rows) => rows.length ? h('div', { class: 'grid' }, rows.map((r) => h('article', { class: 'card' }, h('h3', nm(r)), h('p', { class: 'muted' }, r.description || ''), r.patron ? h('p', { class: 'small' }, r.patron) : null, badge(t(`cl.r_${r.role}`)), h('p', { class: 'small muted' }, `${t('cl.joined')}: ${r.joined_on}`)))) : empty(t('cl.mine_none')));
