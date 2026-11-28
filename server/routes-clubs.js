'use strict';
// School clubs: the administrator creates clubs and places each student in the clubs they belong to.
// Every query is filtered by c.schoolId (from the verified session). Parents and students only see their own linked children's clubs.
const S = require('./security');
const A = require('./access');
const ADMIN = ['school_admin'], STAFF = ['school_admin', 'teacher'], ALL = ['school_admin', 'teacher', 'parent', 'student'];
const ROLES = ['member', 'president', 'vice_president', 'secretary', 'treasurer'];
const DEFAULTS = [['Science Club', 'Club de sciences'], ['Debate Club', 'Club de débat'], ['Drama Club', 'Club de théâtre'], ['Music & Choir', 'Musique et chorale'], ['Football Club', 'Club de football'], ['Handball Club', 'Club de handball'], ['Volleyball Club', 'Club de volleyball'], ['Journalism Club', 'Club de journalisme'], ['Environment Club', 'Club environnement'], ['Red Cross Club', 'Club Croix-Rouge'], ['Scripture Union', 'Union biblique'], ['Art & Craft Club', 'Club d’art et d’artisanat'], ['Chess Club', 'Club d’échecs'], ['ICT / Computer Club', 'Club informatique'], ['Health Club', 'Club santé']];
const classLabel = (n, s) => (n ? `${n}${s ? (s.length === 1 ? '' : ' ') + s : ''}` : null);

module.exports = function (app) {
  const { h, route } = app;
  const seed = async (schoolId) => {
    if ((await h.get('SELECT COUNT(*) n FROM clubs WHERE school_id = ?', schoolId)).n) return;
    for (const [en, fr] of DEFAULTS) await h.run('INSERT INTO clubs (school_id, name_en, name_fr) VALUES (?,?,?)', schoolId, en, fr);
  };
  const names = (b, cur = {}) => { const en = S.str(b.name_en ?? cur.name_en, 120), fr = S.str(b.name_fr ?? cur.name_fr, 120); if (!en && !fr) throw S.bad('name_required'); return { en: en || fr, fr: fr || en }; };
  const club = async (c) => { const id = S.toInt(c.params.id); const r = id === null ? null : await h.get('SELECT * FROM clubs WHERE id = ? AND school_id = ?', id, c.schoolId); if (!r) throw S.notFound(); return r; };

  route('GET', '/clubs', STAFF, async (c) => {
    await seed(c.schoolId);
    return h.all(`SELECT k.id, k.name_en, k.name_fr, k.description, k.patron, k.active, (SELECT COUNT(*) FROM club_members m WHERE m.club_id = k.id) AS members FROM clubs k WHERE k.school_id = ? ORDER BY k.active DESC, k.name_en`, c.schoolId);
  });
  route('POST', '/clubs', ADMIN, async (c) => {
    const n = names(c.body);
    if (await h.get('SELECT 1 FROM clubs WHERE school_id = ? AND LOWER(name_en) = LOWER(?)', c.schoolId, n.en)) throw S.bad('name_in_use');
    const id = await h.insert('INSERT INTO clubs (school_id, name_en, name_fr, description, patron) VALUES (?,?,?,?,?)', c.schoolId, n.en, n.fr, S.str(c.body.description, 400) || null, S.str(c.body.patron, 120) || null);
    await h.audit(c.schoolId, c.user.id, 'club_created', `club:${id}`); return { id };
  });
  route('PUT', '/clubs/:id', ADMIN, async (c) => {
    const k = await club(c); const n = names(c.body, k);
    await h.run('UPDATE clubs SET name_en = ?, name_fr = ?, description = ?, patron = ?, active = ? WHERE id = ? AND school_id = ?', n.en, n.fr, c.body.description === undefined ? k.description : (S.str(c.body.description, 400) || null), c.body.patron === undefined ? k.patron : (S.str(c.body.patron, 120) || null), c.body.active === undefined ? k.active : (c.body.active ? 1 : 0), k.id, c.schoolId);
    await h.audit(c.schoolId, c.user.id, 'club_updated', `club:${k.id}`); return { ok: true };
  });
  route('DELETE', '/clubs/:id', ADMIN, async (c) => {
    const k = await club(c); await h.run('DELETE FROM club_members WHERE club_id = ? AND school_id = ?', k.id, c.schoolId); await h.run('DELETE FROM clubs WHERE id = ? AND school_id = ?', k.id, c.schoolId);
    await h.audit(c.schoolId, c.user.id, 'club_deleted', `club:${k.id}`); return { ok: true };
  });
  route('GET', '/clubs/mine', ALL, async (c) => { // clubs of the children a parent (or the student) may see
    const sc = A.studentScope(c.user); const where = [sc.where], p = [...sc.params];
    if (c.query.student_id) { const sid = S.toInt(c.query.student_id); if (sid === null) throw S.notFound(); where.push('s.id = ?'); p.push(sid); }
    return h.all(`SELECT s.id student_id, s.full_name, k.id club_id, k.name_en, k.name_fr, k.description, k.patron, m.role, m.joined_on FROM club_members m JOIN clubs k ON k.id = m.club_id AND k.school_id = m.school_id JOIN students s ON s.id = m.student_id AND s.school_id = m.school_id WHERE m.school_id = ? AND ${where.join(' AND ')} ORDER BY s.full_name, k.name_en`, c.schoolId, ...p);
  });
  route('GET', '/clubs/:id/members', STAFF, async (c) => {
    const k = await club(c);
    const members = await h.all(`SELECT s.id student_id, s.student_code, s.full_name, m.role, m.joined_on, cl.name cname, cl.section csection FROM club_members m JOIN students s ON s.id = m.student_id AND s.school_id = m.school_id LEFT JOIN classes cl ON cl.id = s.class_id WHERE m.club_id = ? AND m.school_id = ? ORDER BY s.full_name`, k.id, c.schoolId);
    return { club: k, members: members.map((r) => ({ student_id: r.student_id, student_code: r.student_code, full_name: r.full_name, role: r.role, joined_on: r.joined_on, class_label: classLabel(r.cname, r.csection) })) };
  });
  route('POST', '/clubs/:id/members', ADMIN, async (c) => {
    const k = await club(c); const ids = (Array.isArray(c.body.student_ids) ? c.body.student_ids : [c.body.student_id]).map(S.toInt).filter((x) => x !== null).slice(0, 100);
    const role = ROLES.includes(c.body.role) ? c.body.role : 'member'; let added = 0;
    for (const sid of ids) {
      if (!await h.get("SELECT 1 FROM students WHERE id = ? AND school_id = ? AND status = 'active'", sid, c.schoolId)) continue;
      if (await h.get('SELECT 1 FROM club_members WHERE club_id = ? AND student_id = ?', k.id, sid)) continue;
      await h.run('INSERT INTO club_members (school_id, club_id, student_id, role) VALUES (?,?,?,?)', c.schoolId, k.id, sid, role); added++;
    }
    await h.audit(c.schoolId, c.user.id, 'club_members_added', `club:${k.id}`, { added }); return { added };
  });
  route('PUT', '/clubs/:id/members/:sid', ADMIN, async (c) => {
    const k = await club(c); const sid = S.toInt(c.params.sid); if (sid === null || !ROLES.includes(c.body.role)) throw S.bad('invalid_action');
    await h.run('UPDATE club_members SET role = ? WHERE club_id = ? AND student_id = ? AND school_id = ?', c.body.role, k.id, sid, c.schoolId); return { ok: true };
  });
  route('DELETE', '/clubs/:id/members/:sid', ADMIN, async (c) => {
    const k = await club(c); const sid = S.toInt(c.params.sid); if (sid === null) throw S.notFound();
    await h.run('DELETE FROM club_members WHERE club_id = ? AND student_id = ? AND school_id = ?', k.id, sid, c.schoolId);
    await h.audit(c.schoolId, c.user.id, 'club_member_removed', `club:${k.id}`); return { ok: true };
  });
};
