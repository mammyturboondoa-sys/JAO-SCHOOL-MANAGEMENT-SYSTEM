'use strict';
// Stay signed in: one sign-in keeps working for a long time and across server restarts; Sign out still ends it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server/app');
const { client, PW } = require('./helpers');

test('session survives a restart, is renewed on app start, lasts about a year, and Sign out ends it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jao-stay-'));
  const boot = async () => { const a = await createApp({ dbFile: path.join(dir, 't.db'), dataDir: dir, env: { JAO_REGISTER_LIMIT: '1000' } }); await new Promise((r) => a.server.listen(0, '127.0.0.1', r)); a.base = `http://127.0.0.1:${a.server.address().port}`; a.stop = () => new Promise((r) => { a.server.close(r); a.server.closeAllConnections?.(); }); return a; };
  let app = await boot();
  await app.h.tx(() => app.createSchool({ name: 'Stay', adminName: 'Admin', adminEmail: 'a@stay.test', adminPassword: PW, mustChange: false }, true));
  const c = client(app);
  const login = await c.post('/auth/login', { email: 'a@stay.test', password: PW });
  assert.equal(login.status, 200);
  assert.match(login.headers.get('set-cookie'), /Max-Age=34560000/, 'cookie lasts 400 days');
  const row = await app.h.get('SELECT expires_at FROM sessions');
  assert.ok(row.expires_at - Date.now() > 300 * 24 * 3600 * 1000, 'server session lasts about a year');
  const me = await c.get('/auth/me'); assert.equal(me.status, 200); assert.match(me.headers.get('set-cookie'), /Max-Age=34560000/, 'cookie renewed on app start');
  const cookie = c.cookie; await app.stop();
  app = await boot(); // the server restarts; the person comes back later with the same cookie
  const back = client(app); back.cookie = cookie;
  assert.equal((await back.get('/auth/me')).status, 200, 'still signed in after restart');
  await app.h.run('UPDATE sessions SET expires_at = ?', Date.now() + 5 * 24 * 3600 * 1000); // pretend a year passed since the last visit
  assert.equal((await back.get('/auth/me')).status, 200); // opening the app renews it
  assert.ok((await app.h.get('SELECT expires_at FROM sessions')).expires_at - Date.now() > 300 * 24 * 3600 * 1000);
  back.csrf = (await back.get('/auth/me')).data.csrf;
  assert.equal((await back.post('/auth/logout', {})).status, 200);
  const after = client(app); after.cookie = cookie; assert.equal((await after.get('/auth/me')).status, 401, 'Sign out ends the session');
  await app.stop();
});
