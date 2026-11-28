'use strict';
// Data Import Centre: "Parents" category. An Excel/CSV of parents creates their sign-in accounts and links each child.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp, client, makeSchool, makeOwner, seedSchool } = require('./helpers');
const X = require('../server/xlsx');

let app, A, B, codeA, s1, s2, s3, s4, sB;
const b64 = (buf) => buf.toString('base64');
const HEAD = ['Parent full name', 'Phone', 'E-mail', 'Relationship', 'Student ID(s)'];
const sheetOf = (rows, headers = HEAD) => b64(X.writeXlsx([{ name: 'Data', rows: [headers, ...rows] }]));
const preview = (cl, file, extra = {}) => cl.admin.post('/import/preview', { category: 'parents', lang: 'en', file: { name: 'parents.xlsx', data: file }, ...extra });
const commit = (cl, file, extra = {}) => cl.admin.post('/import/commit', { category: 'parents', lang: 'en', confirm: true, file: { name: 'parents.xlsx', data: file }, ...extra });
const loginParent = async (code, identifier, password) => { const c = client(app); const r = await c.post('/auth/login', { school_code: code, identifier, password }); if (r.status === 200) c.csrf = r.data.csrf; return { c, r }; };

const parentReady = async (code, identifier, temp) => { // sign in with the temporary password, choose a new one (compulsory), sign in again
  const first = await loginParent(code, identifier, temp); assert.equal(first.r.status, 200); assert.equal(first.r.data.user.must_change_password, true);
  assert.equal((await first.c.post('/auth/change-password', { current_password: temp, new_password: 'Parent-New-Pass1!' })).status, 200);
  const again = await loginParent(code, identifier, 'Parent-New-Pass1!'); assert.equal(again.r.status, 200); return again.c;
};

test.before(async () => {
  app = await startTestApp(); await makeOwner(app);
  await makeSchool(app, 'Imp Par A', 'admin.ipa@test.local'); await makeSchool(app, 'Imp Par B', 'admin.ipb@test.local');
  A = await seedSchool(app, 'admin.ipa@test.local', 'A'); B = await seedSchool(app, 'admin.ipb@test.local', 'B');
  codeA = (await app.h.get("SELECT code FROM schools WHERE name = 'Imp Par A'")).code;
  // seedSchool gives every student a guardian with phone +237600000000 (no sign-in account yet)
  s1 = await A.mk('Alice Alpha', 'G One'); s2 = await A.mk('Aaron Alpha', 'G Two'); s3 = await A.mk('Abel Alpha', 'G Three'); s4 = await A.mk('Ada Alpha', 'G Four');
  sB = await B.mk('Bob Beta', 'G Beta');
});
test.after(() => app.stop());

test('the Parents template is offered in both languages with the right columns', async () => {
  const cats = (await A.admin.get('/import/categories?lang=fr')).data; const c = cats.find((x) => x.key === 'parents');
  assert.ok(c, 'category listed'); assert.equal(c.secret, true); assert.deepEqual(c.columns.filter((x) => x.required).map((x) => x.key), ['full_name', 'student_codes']);
  for (const lang of ['en', 'fr']) { const r = await A.admin.get(`/import/template/parents?lang=${lang}`); assert.equal(r.status, 200); assert.equal(r.data.slice(0, 2).toString(), 'PK'); }
});

test('preview explains every problem row; unknown students, missing contact, clashes with other accounts', async () => {
  const file = sheetOf([
    ['Anne Ngu', '+237 600 00 00 00', '', 'Mother', s1.student_code],
    ['No Contact', '', '', 'Mother', s2.student_code],
    ['Ghost Parent', '+237 611 11 11 11', '', 'Father', 'NOPE-9999'],
    ['Teacher Clash', '+237 622 22 22 22', 'teacher.A@test.local', 'Father', s2.student_code],
    ['Bad Phone', 'abc', '', 'Father', s2.student_code],
  ]);
  const p = await preview(A, file); assert.equal(p.status, 200);
  assert.equal(p.data.summary.ok, 1); assert.equal(p.data.summary.errors, 4);
  const codes = p.data.rows.map((r) => r.errors.map((e) => e.code));
  assert.deepEqual(codes[0], []); assert.ok(codes[1].includes('contact_required')); assert.ok(codes[2].includes('student_not_found')); assert.ok(codes[3].includes('email_in_use')); assert.ok(codes[4].includes('bad_phone'));
  assert.equal((await commit(A, file)).data.error, 'validation_failed', 'nothing is saved while rows are invalid');
  assert.equal((await app.h.get("SELECT COUNT(*) n FROM users WHERE school_id = ? AND role = 'parent'", A.admin.schoolId ?? (await app.h.get("SELECT id FROM schools WHERE name = 'Imp Par A'")).id)).n, 0);
});

let firstBatch, anne, john, anneC;
test('commit creates the accounts, links every child (reusing the student’s own guardian record) and the parent can sign in', async () => {
  const file = sheetOf([
    ['Anne Ngu', '+237 600 00 00 00', '', 'Mother', `${s1.student_code}; ${s2.student_code}`],
    ['John Fon', '+237 699 00 00 02', 'john@mail.com', 'Father', s3.student_code],
    ['Broken', '', '', 'Mother', 'NOPE-1'],
  ]);
  const r = await commit(A, file, { options: { skip_invalid: true } });
  assert.equal(r.status, 200); assert.equal(r.data.inserted, 2); assert.equal(r.data.errors, 1); firstBatch = r.data.batch_id;
  assert.equal(r.data.credentials.length, 2);
  anne = r.data.credentials.find((c) => c.name === 'Anne Ngu'); john = r.data.credentials.find((c) => c.name === 'John Fon');
  assert.ok(anne.password.length >= 10); assert.equal(anne.school_code, codeA); assert.equal(anne.login, '+237600000000'); assert.equal(john.login, '+237699000002');

  anneC = await parentReady(codeA, '+237 600 00 00 00', anne.password);
  assert.deepEqual((await anneC.get('/parent/children')).data.map((k) => k.full_name).sort(), ['Aaron Alpha', 'Alice Alpha']);
  const jTemp = await loginParent(codeA, 'john@mail.com', john.password); assert.equal(jTemp.r.status, 200, 'a parent with an e-mail can also sign in with it');
  const jC = await parentReady(codeA, '+237 699 00 00 02', john.password);
  assert.deepEqual((await jC.get('/parent/children')).data.map((k) => k.full_name), ['Abel Alpha']);
  // the student's existing guardian record was reused, not duplicated
  const links = await app.h.all('SELECT g.user_id FROM guardians g JOIN student_guardians sg ON sg.guardian_id = g.id WHERE sg.student_id = ?', s1.id);
  assert.equal(links.length, 1); assert.ok(links[0].user_id);
  // the administrator sees them in the normal Parents list
  const list = (await A.admin.get('/parents')).data; assert.ok(list.find((p) => p.name === 'Anne Ngu' && p.children.length === 2));
});

test('importing again never duplicates; a new child is added to the existing account; "skip" leaves existing parents alone', async () => {
  const same = sheetOf([['Anne Ngu', '+237600000000', '', 'Mother', `${s1.student_code}; ${s2.student_code}`]]);
  const p = await preview(A, same); assert.equal(p.data.summary.exists, 1); assert.equal(p.data.summary.will_create, 0);
  const r0 = await commit(A, same); assert.equal(r0.status, 400); assert.equal(r0.data.error, 'nothing_to_import');
  const more = sheetOf([['Anne Ngu', '+237 600 00 00 00', '', 'Mother', `${s2.student_code} ${s4.student_code}`]]);
  assert.equal((await commit(A, more, { options: { existing: 'skip' } })).data.error, 'nothing_to_import');
  const r = await commit(A, more); assert.equal(r.status, 200); assert.equal(r.data.inserted, 0); assert.equal(r.data.updated, 1); assert.equal(r.data.credentials.length, 0, 'no new password for an existing account');
  assert.equal((await loginParent(codeA, '+237 600 00 00 00', 'Parent-New-Pass1!')).r.status, 200, 'her own password still works (not reset)');
  assert.deepEqual((await anneC.get('/parent/children')).data.map((k) => k.full_name).sort(), ['Aaron Alpha', 'Ada Alpha', 'Alice Alpha']);
  assert.equal((await app.h.get("SELECT COUNT(*) n FROM users WHERE school_id = ? AND role = 'parent' AND name = 'Anne Ngu'", (await app.h.get("SELECT id FROM schools WHERE name = 'Imp Par A'")).id)).n, 1);
});

test('one account per person: phone and e-mail of two different accounts in one row is refused; a repeated parent in one file is flagged', async () => {
  const p = await preview(A, sheetOf([
    ['Mixed', '+237 600 00 00 00', 'john@mail.com', 'Mother', s3.student_code],
    ['Twice', '+237 655 55 55 55', '', 'Mother', s3.student_code],
    ['Twice again', '+237 655 55 55 55', '', 'Mother', s3.student_code],
  ]));
  assert.ok(p.data.rows[0].errors.some((e) => e.code === 'account_conflict'));
  assert.deepEqual(p.data.rows[1].errors, []); assert.ok(p.data.rows[2].errors.some((e) => e.code === 'dup_in_file'));
});

test('French error messages and French column headings are understood', async () => {
  const f = sheetOf([['Marie Tabi', '+237 677 00 00 09', '', 'Mère', 'XXX']], ['Nom complet du parent', 'Téléphone', 'E-mail', 'Lien de parenté', 'Matricule(s) des élèves']);
  const p = await preview(A, f, { lang: 'fr' }); assert.equal(p.status, 200);
  assert.match(p.data.rows[0].errors[0].text, /Aucun élève avec le matricule/);
});

test('schools stay separate: the same phone in another school makes a separate account and cannot reach this school’s students', async () => {
  const before = (await app.h.get("SELECT COUNT(*) n FROM users WHERE role = 'parent'")).n;
  const r = await commit(B, sheetOf([['Beta Mum', '+237 600 00 00 00', '', 'Mother', sB.student_code]])); assert.equal(r.status, 200); assert.equal(r.data.inserted, 1);
  assert.equal((await app.h.get("SELECT COUNT(*) n FROM users WHERE role = 'parent'")).n, before + 1);
  const bC = await parentReady((await app.h.get("SELECT code FROM schools WHERE name = 'Imp Par B'")).code, '+237 600 00 00 00', r.data.credentials[0].password);
  const kids = (await bC.get('/parent/children')).data;
  assert.deepEqual(kids.map((k) => k.full_name), ['Bob Beta']);
  const sch = await app.h.get("SELECT id FROM schools WHERE name = 'Imp Par A'");
  assert.equal((await app.h.get("SELECT COUNT(*) n FROM users WHERE school_id = ? AND name = 'Beta Mum'", sch.id)).n, 0);
  const t = client(app); await t.login('teacher.A@test.local', A.teacherPw); assert.ok([401, 403].includes((await t.post('/import/preview', { category: 'parents', lang: 'en', file: { name: 'x', data: sheetOf([['X', '+237 600 12 12 12', '', 'Mother', s1.student_code]]) } })).status), 'teachers cannot import');
});

test('rolling back a parent import removes the new accounts and unlinks the guardians again', async () => {
  const r = await commit(A, sheetOf([['Rita Roll', '+237 688 00 00 01', '', 'Mother', s4.student_code]]));
  assert.equal(r.status, 200); assert.equal(r.data.inserted, 1);
  const sch = (await app.h.get("SELECT id FROM schools WHERE name = 'Imp Par A'")).id;
  assert.equal((await app.h.get("SELECT COUNT(*) n FROM user_phones WHERE school_id = ? AND phone = '+237688000001'", sch)).n, 1);
  const rb = await A.admin.post(`/import/history/${r.data.batch_id}/rollback`, { confirm: true }); assert.equal(rb.status, 200); assert.equal(rb.data.status, 'rolled_back');
  assert.equal((await app.h.get("SELECT COUNT(*) n FROM users WHERE school_id = ? AND name = 'Rita Roll'", sch)).n, 0);
  assert.equal((await app.h.get("SELECT COUNT(*) n FROM user_phones WHERE school_id = ? AND phone = '+237688000001'", sch)).n, 0);
  assert.equal((await app.h.get("SELECT COUNT(*) n FROM guardians WHERE school_id = ? AND full_name = 'Rita Roll'", sch)).n, 0);
  assert.equal((await loginParent(codeA, '+237 600 00 00 00', 'Parent-New-Pass1!')).r.status, 200, 'earlier accounts are untouched');
});
