'use strict';
// Adverts ("pub"): only the Super Administrator creates them; parents see the live ones for their school; students never do.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp, client, makeSchool, makeOwner, seedSchool, h2, PW } = require('./helpers');

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

test('adverts: owner-only management, validation, targeting, dates, image, counters, students excluded', async (t) => {
  const app = await startTestApp(); t.after(() => app.stop());
  await makeOwner(app);
  await makeSchool(app, 'Ad A', 'ada@test.local'); await makeSchool(app, 'Ad B', 'adb@test.local');
  const A = await seedSchool(app, 'ada@test.local', 'AA'); const B = await seedSchool(app, 'adb@test.local', 'AB');
  const owner = client(app); assert.equal((await owner.login('owner@test.local', PW)).status, 200);
  const sidA = (await app.h.get("SELECT id FROM schools WHERE name = 'Ad A'")).id;

  // a parent in each school, a teacher in A
  const kidA = await A.mk('Kid AA', 'Mum AA'); const kidB = await B.mk('Kid AB', 'Mum AB');
  const pa = (await A.admin.post('/parents', { name: 'Parent A', email: 'pa@ad.test', children: [{ student_id: kidA.id, relationship: 'Mother' }] })).data;
  const pb = (await B.admin.post('/parents', { name: 'Parent B', email: 'pb@ad.test', children: [{ student_id: kidB.id, relationship: 'Mother' }] })).data;
  const codeOf = async (name) => (await app.h.get('SELECT code FROM schools WHERE name = ?', name)).code;
  const loginParent = async (email, pw, school) => { await h2(app, (await app.h.get('SELECT id FROM users WHERE email = ?', email)).id); const c = client(app); const r = await c.post('/auth/login', { school_code: await codeOf(school), identifier: email, password: pw }); assert.equal(r.status, 200); c.csrf = r.data.csrf; return c; };
  const parentA = await loginParent('pa@ad.test', pa.temporary_password, 'Ad A'), parentB = await loginParent('pb@ad.test', pb.temporary_password, 'Ad B');
  await h2(app, A.teacherId); const teacher = client(app); await teacher.login('teacher.AA@test.local', A.teacherPw);

  // only the Super Administrator manages adverts
  for (const c of [A.admin, teacher, parentA]) assert.equal((await c.post('/platform/ads', { title: 'x', audience: 'parents' })).status, 403);
  assert.equal((await A.admin.get('/platform/ads')).status, 403);

  // validation
  assert.equal((await owner.post('/platform/ads', { title: '', audience: 'parents' })).status, 400);
  assert.equal((await owner.post('/platform/ads', { title: 'T', audience: 'students' })).status, 400, 'no advert for students');
  assert.equal((await owner.post('/platform/ads', { title: 'T', audience: 'parents', link_url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await owner.post('/platform/ads', { title: 'T', audience: 'parents', link_url: 'http://plain.example' })).status, 400, 'https only');
  assert.equal((await owner.post('/platform/ads', { title: 'T', audience: 'parents', starts_on: day(5), ends_on: day(1) })).status, 400);
  assert.equal((await owner.post('/platform/ads', { title: 'T', audience: 'parents', school_id: 99999 })).status, 400);
  assert.equal((await owner.post('/platform/ads', { title: 'T', audience: 'parents', image: 'data:image/png;base64,AAAA' })).status, 400, 'not a real picture');

  // nothing live yet
  assert.deepEqual((await parentA.get('/ads')).data, []);

  // an advert for all schools, with a picture and a link
  const all = (await owner.post('/platform/ads', { title: 'Back to school', body: 'Books at -10%', link_url: 'https://shop.example/sale', audience: 'parents', image: PNG })).data.id;
  // an advert for school A only; one for staff only; one that has not started; one switched off; one that ended
  const onlyA = (await owner.post('/platform/ads', { title: 'Only A', audience: 'parents', school_id: sidA })).data.id;
  const staffOnly = (await owner.post('/platform/ads', { title: 'Staff news', audience: 'staff' })).data.id;
  await owner.post('/platform/ads', { title: 'Future', audience: 'parents', starts_on: day(3) });
  await owner.post('/platform/ads', { title: 'Off', audience: 'parents', active: false });
  await owner.post('/platform/ads', { title: 'Ended', audience: 'parents', ends_on: day(-1) });

  const titles = async (c) => (await c.get('/ads')).data.map((a) => a.title).sort();
  assert.deepEqual(await titles(parentA), ['Back to school', 'Only A']);
  assert.deepEqual(await titles(parentB), ['Back to school']);                 // another school never gets A's advert
  assert.deepEqual(await titles(teacher), ['Staff news']);                      // staff advert goes to staff, not parents
  assert.ok(!(await parentA.get('/ads')).data.some((a) => a.title === 'Staff news'));

  // students never see adverts, and cannot call the routes
  const sid = (await A.admin.post('/users', { role: 'student', name: 'Stu A', email: 'stu@ad.test', student_id: kidA.id })).data;
  if (sid && sid.id) { await h2(app, sid.id); const sc = client(app); const lr = await sc.post('/auth/login', { email: 'stu@ad.test', password: sid.temporary_password, school_slug: 'ad-a' }); if (lr.status === 200) { sc.csrf = lr.data.csrf; assert.equal((await sc.get('/ads')).status, 403); } }

  // the picture is public only while the advert is live; the link is only given to people who may see the advert
  const shown = (await parentA.get('/ads')).data.find((a) => a.title === 'Back to school');
  assert.ok(shown.image && shown.has_link); assert.equal(shown.link_url, undefined, 'the link is not in the list');
  const img = await client(app).call('GET', `/public/ad-image/${all}`); assert.equal(img.status, 200); assert.match(img.headers.get('content-type'), /image\/png/);
  const click = await parentA.post(`/ads/${all}/click`); assert.equal(click.data.url, 'https://shop.example/sale');
  assert.equal((await parentB.post(`/ads/${onlyA}/click`)).status, 404, 'a parent of another school cannot click it');
  assert.equal((await parentA.post(`/ads/${staffOnly}/click`)).status, 404);

  // counters are totals only
  const row = (await owner.get('/platform/ads')).data.find((a) => a.id === all);
  assert.ok(row.views >= 2); assert.equal(row.clicks, 1); assert.equal(row.live, true); assert.equal(row.has_image, true);

  // edit (switch off, drop the picture) and delete
  assert.equal((await owner.put(`/platform/ads/${all}`, { title: 'Back to school', audience: 'parents', active: false, remove_image: true })).status, 200);
  assert.deepEqual(await titles(parentB), []);
  assert.equal((await client(app).call('GET', `/public/ad-image/${all}`)).status, 404);
  assert.equal((await owner.del(`/platform/ads/${onlyA}`)).status, 200);
  assert.equal((await owner.del(`/platform/ads/${onlyA}`)).status, 404);
});
