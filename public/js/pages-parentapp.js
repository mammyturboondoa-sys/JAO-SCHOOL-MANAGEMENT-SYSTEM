// "JAO Parent Door" install-link card, shown to the school administrator on the Parents page.
import { DICT } from './i18n.js';
import { t, h, get, toast, fail, load } from './ui.js';
const add = (key, en, fr) => { DICT.en[key] = en; DICT.fr[key] = fr; };
add('pa2.title', 'JAO Parent Door — install link for parents', 'JAO Parent Door — lien d’installation pour les parents');
add('pa2.text', 'Send this link to parents by WhatsApp, SMS or e-mail. It opens the separate JAO Parent Door app (not this school app) and shows the Install button.', 'Envoyez ce lien aux parents par WhatsApp, SMS ou e-mail. Il ouvre l’application séparée JAO Parent Door (pas cette application d’école) et affiche le bouton Installer.');
add('pa2.copy', 'Copy link', 'Copier le lien'); add('pa2.copied', 'Link copied.', 'Lien copié.');
add('pa2.wa', 'WhatsApp', 'WhatsApp'); add('pa2.sms', 'SMS', 'SMS'); add('pa2.mail', 'E-mail', 'E-mail');
add('pa2.not_set', 'The Parent Door address is not set yet. Ask the platform owner to set JAO_PARENT_APP_URL (see the deployment guide).', 'L’adresse de Parent Door n’est pas encore configurée. Demandez au propriétaire de la plateforme de définir JAO_PARENT_APP_URL (voir le guide de déploiement).');
add('pa2.code', 'Your school code (parents need it to sign in):', 'Code de votre école (nécessaire aux parents pour se connecter) :');
add('pa2.msg', 'Hello, {school} invites you to install JAO Parent Door to follow your child’s results, report cards and school news. Open this link and press Install: {link}', 'Bonjour, {school} vous invite à installer JAO Parent Door pour suivre les résultats, bulletins et actualités de votre enfant. Ouvrez ce lien et appuyez sur Installer : {link}');
add('pa2.subject', 'Install JAO Parent Door', 'Installer JAO Parent Door');

export function parentAppCard() {
  const box = h('div', { class: 'card', style: { marginBottom: '1rem' } });
  load(box, () => get('/parent-app/link'), (d) => {
    if (!d.configured) return h('div', h('h3', t('pa2.title')), h('p', { class: 'muted' }, t('pa2.not_set')), h('p', t('pa2.code'), ' ', h('strong', d.school_code || '—')));
    const msg = t('pa2.msg', { school: d.school_name, link: d.link });
    const copy = async (text, ok) => { try { await navigator.clipboard.writeText(text); toast(ok); } catch { const i = h('input', { value: text }); document.body.appendChild(i); i.select(); try { document.execCommand('copy'); toast(ok); } catch (e) { fail(e); } i.remove(); } };
    const open = (u) => window.open(u, '_blank', 'noopener');
    return h('div', h('h3', t('pa2.title')), h('p', { class: 'muted' }, t('pa2.text')),
      h('input', { readonly: true, value: d.link, style: { width: '100%' }, onfocus: (e) => e.target.select(), 'aria-label': t('pa2.title') }),
      h('p', { class: 'small muted' }, t('pa2.code'), ' ', h('strong', d.school_code || '—')),
      h('div', { class: 'actions-cell', style: { display: 'flex', gap: '.5rem', flexWrap: 'wrap' } },
        h('button', { class: 'btn btn-primary btn-sm', onclick: () => copy(d.link, t('pa2.copied')) }, t('pa2.copy')),
        h('button', { class: 'btn btn-sm', onclick: () => open(`https://wa.me/?text=${encodeURIComponent(msg)}`) }, t('pa2.wa')),
        h('button', { class: 'btn btn-sm', onclick: () => open(`sms:?&body=${encodeURIComponent(msg)}`) }, t('pa2.sms')),
        h('button', { class: 'btn btn-sm', onclick: () => open(`mailto:?subject=${encodeURIComponent(t('pa2.subject'))}&body=${encodeURIComponent(msg)}`) }, t('pa2.mail'))));
  });
  return box;
}
