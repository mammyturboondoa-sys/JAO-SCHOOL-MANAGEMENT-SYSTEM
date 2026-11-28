'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp, client, makeSchool, seedSchool, PW } = require('./helpers');

test('DOUDOUS² exposes configured AI providers without revealing keys', async () => {
  const app = await startTestApp({ env: {
    GEMINI_API_KEY: 'test-gemini-secret', GEMINI_MODEL: 'gemini-test',
    CLAUDE_API_KEY: 'test-claude-secret', CLAUDE_MODEL: 'claude-test',
  } });
  try {
    await makeSchool(app, 'Provider School', 'provider@test.local');
    const admin = client(app); await admin.login('provider@test.local', PW);
    const status = (await admin.get('/dudus/status')).data;
    assert.equal(status.ai_configured, true);
    assert.equal(status.provider, 'gemini');
    assert.deepEqual(status.providers, { gemini: true, claude: true, openai: false });
    assert.equal(JSON.stringify(status).includes('test-gemini-secret'), false);
    assert.equal(JSON.stringify(status).includes('test-claude-secret'), false);
  } finally { await app.stop(); }
});

test('DOUDOUS² uses Gemini first, keeps recent conversation context, and can fall back to Claude', async () => {
  const app = await startTestApp({ env: {
    GEMINI_API_KEY: 'test-gemini-secret', GEMINI_MODEL: 'gemini-test',
    CLAUDE_API_KEY: 'test-claude-secret', CLAUDE_MODEL: 'claude-test',
  } });
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.includes('generativelanguage.googleapis.com')) {
      calls.push({ provider: 'gemini', url: target, options });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Gemini answer based on JAO help.' }] } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (target.includes('api.anthropic.com')) {
      calls.push({ provider: 'claude', url: target, options });
      return new Response(JSON.stringify({ content: [{ type: 'text', text: 'Claude answer.' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return originalFetch(url, options);
  };
  try {
    await makeSchool(app, 'AI School', 'ai@test.local');
    const admin = client(app); await admin.login('ai@test.local', PW);
    const first = await admin.post('/dudus/chat', { message: 'How do I register a student?', language: 'en' });
    assert.equal(first.status, 200);
    assert.equal(first.data.provider, 'gemini');
    const second = await admin.post('/dudus/chat', { message: 'Can you repeat the first steps?', language: 'en' });
    assert.equal(second.status, 200);
    assert.equal(second.data.provider, 'gemini');
    assert.equal(calls.length, 2);
    assert.equal(calls[0].options.headers['x-goog-api-key'], 'test-gemini-secret');
    assert.equal(calls[0].url.includes('test-gemini-secret'), false, 'API key must not appear in the URL');
    const secondBody = JSON.parse(calls[1].options.body);
    assert.ok(secondBody.contents.some((turn) => turn.role === 'model' && turn.parts[0].text.includes('Gemini answer')),
      'recent assistant response is included as conversation context');
  } finally {
    global.fetch = originalFetch;
    await app.stop();
  }
});

test('DOUDOUS² answers administrator aggregate questions from live school counts only', async () => {
  const app = await startTestApp();
  try {
    await makeSchool(app, 'Aggregate School', 'aggregate@test.local');
    const seeded = await seedSchool(app, 'aggregate@test.local', 'AGG');
    await seeded.mk('Sample Learner', 'Sample Guardian');
    const answer = (await seeded.admin.post('/dudus/chat', { message: 'How many students, classes and teachers are in the school?', language: 'en' })).data.text;
    assert.match(answer, /active_students=1/);
    assert.match(answer, /active_classes=1/);
    assert.match(answer, /active_teachers=1/);
    assert.doesNotMatch(answer, /Sample Learner|Sample Guardian/);
  } finally { await app.stop(); }
});

test('DOUDOUS² uses Claude when Gemini is unavailable', async () => {
  const app = await startTestApp({ env: {
    GEMINI_API_KEY: 'test-gemini-secret', GEMINI_MODEL: 'gemini-test',
    CLAUDE_API_KEY: 'test-claude-secret', CLAUDE_MODEL: 'claude-test',
  } });
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.includes('generativelanguage.googleapis.com')) {
      calls.push('gemini');
      return new Response(JSON.stringify({ error: { message: 'temporarily unavailable' } }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    }
    if (target.includes('api.anthropic.com')) {
      calls.push('claude');
      return new Response(JSON.stringify({ content: [{ type: 'text', text: 'Claude fallback answer.' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return originalFetch(url, options);
  };
  try {
    await makeSchool(app, 'Fallback School', 'fallback@test.local');
    const admin = client(app); await admin.login('fallback@test.local', PW);
    const result = await admin.post('/dudus/chat', { message: 'How do I register a student?', language: 'en' });
    assert.equal(result.status, 200);
    assert.equal(result.data.provider, 'claude');
    assert.match(result.data.text, /Claude fallback answer/);
    assert.deepEqual(calls, ['gemini', 'claude']);
  } finally {
    global.fetch = originalFetch;
    await app.stop();
  }
});

test('DOUDOUS² gives school administrators aggregate academic insights without exposing student identities', async () => {
  const app = await startTestApp();
  try {
    await makeSchool(app, 'Academic AI School', 'academic-ai@test.local');
    const seeded = await seedSchool(app, 'academic-ai@test.local', 'AIA');
    const one = await seeded.mk('Private Learner One', 'Private Guardian One');
    const two = await seeded.mk('Private Learner Two', 'Private Guardian Two');
    const assessment = await seeded.admin.post('/assessments', {
      class_id: seeded.cls, subject_id: seeded.maths, term_id: seeded.term,
      name: 'AI test', type: 'test', max_score: 20, date: '2026-11-20',
    });
    assert.equal(assessment.status, 200);
    const saved = await seeded.admin.put(`/assessments/${assessment.data.id}/grades`, {
      entries: [
        { student_id: one.id, score: 16, status: 'graded' },
        { student_id: two.id, score: 8, status: 'graded' },
      ],
    });
    assert.equal(saved.status, 200);
    const result = await seeded.admin.post('/dudus/chat', { message: 'Analyse academic performance and average results by class and subject', language: 'en' });
    assert.equal(result.status, 200);
    assert.match(result.data.text, /average_percent=60/);
    assert.match(result.data.text, /students_assessed=2/);
    assert.match(result.data.text, /Maths/);
    assert.doesNotMatch(result.data.text, /Private Learner|Private Guardian/);
  } finally { await app.stop(); }
});

test('DOUDOUS² does not provide school-wide academic insights to non-administrators', async () => {
  const app = await startTestApp();
  try {
    await makeSchool(app, 'Teacher AI School', 'teacher-ai@test.local');
    const seeded = await seedSchool(app, 'teacher-ai@test.local', 'TIA');
    const teacher = client(app);
    await teacher.login(`teacher.TIA@test.local`, seeded.teacherPw);
    const result = await teacher.post('/dudus/chat', { message: 'Analyse academic performance and average results', language: 'en' });
    assert.equal(result.status, 200);
    assert.doesNotMatch(result.data.text, /Live academic aggregate/);
  } finally { await app.stop(); }
});

test('DOUDOUS² Action Engine registers a complete student only after admin confirmation', async () => {
  const app = await startTestApp();
  try {
    await makeSchool(app, 'Action School', 'action@test.local');
    const seeded = await seedSchool(app, 'action@test.local', 'ACT');
    const before = await app.h.get('SELECT COUNT(*) AS n FROM students WHERE school_id = (SELECT id FROM schools WHERE name = ?)', 'Action School');
    const preview = await seeded.admin.post('/dudus/action-preview', {
      action: 'student_registration', full_name: 'Amina Sample', dob: '2013-04-12', enrolled_on: '2026-09-01',
      year_id: seeded.year, class_id: seeded.cls, gender: 'female', guardian_name: 'Sample Guardian',
      guardian_relationship: 'Mother', guardian_phone: '+237600000001',
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.data.mode, 'preview');
    assert.equal(preview.data.saved, false);
    const stillBefore = await app.h.get('SELECT COUNT(*) AS n FROM students WHERE school_id = (SELECT id FROM schools WHERE name = ?)', 'Action School');
    assert.equal(stillBefore.n, before.n, 'preview must not create a student');
    const committed = await seeded.admin.post('/dudus/action-commit', { confirmation_token: preview.data.confirmation_token });
    assert.equal(committed.status, 200);
    assert.equal(committed.data.saved, true);
    const student = await app.h.get('SELECT full_name FROM students WHERE id = ?', committed.data.student_id);
    assert.equal(student.full_name, 'Amina Sample');
    const guardian = await app.h.get('SELECT full_name, phone FROM guardians WHERE id = (SELECT guardian_id FROM student_guardians WHERE student_id = ?)', committed.data.student_id);
    assert.equal(guardian.full_name, 'Sample Guardian');
    const replay = await seeded.admin.post('/dudus/action-commit', { confirmation_token: preview.data.confirmation_token });
    assert.equal(replay.status, 400, 'confirmation token is single-use');
  } finally { await app.stop(); }
});

test('DOUDOUS² Action Engine blocks teachers and rejects unknown classes', async () => {
  const app = await startTestApp();
  try {
    await makeSchool(app, 'Action Security School', 'action-security@test.local');
    const seeded = await seedSchool(app, 'action-security@test.local', 'ACS');
    const teacher = client(app);
    await teacher.login('teacher.ACS@test.local', seeded.teacherPw);
    const denied = await teacher.post('/dudus/action-preview', {
      action: 'student_registration', first_name: 'A', last_name: 'B',
      date_of_birth: '2013-01-01', class_name: 'Form 1', section: 'A',
    });
    assert.equal(denied.status, 403);
    const invalid = await seeded.admin.post('/dudus/action-preview', {
      action: 'student_registration', first_name: 'A', last_name: 'B',
      date_of_birth: '2013-01-01', class_name: 'Not a class', section: 'A',
    });
    assert.equal(invalid.status, 400);
  } finally { await app.stop(); }
});

test('DOUDOUS² publishes parent messages through JAO announcements after confirmation', async () => {
  const app = await startTestApp();
  try {
    await makeSchool(app, 'Parent Draft School', 'parent-draft@test.local');
    const seeded = await seedSchool(app, 'parent-draft@test.local', 'PDS');
    const preview = await seeded.admin.post('/dudus/action-preview', {
      action: 'parent_message', subject: 'Term meeting', message: 'The meeting is scheduled for Friday.', audience: 'all_parents',
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.data.sent, false);
    const commit = await seeded.admin.post('/dudus/action-commit', { confirmation_token: preview.data.confirmation_token });
    assert.equal(commit.status, 200);
    assert.equal(commit.data.sent, true);
    const announcement = await app.h.get("SELECT title, body, audience, important FROM announcements WHERE school_id = (SELECT id FROM schools WHERE name = ?)", 'Parent Draft School');
    assert.equal(announcement.title, 'Term meeting');
    assert.equal(announcement.body, 'The meeting is scheduled for Friday.');
    assert.equal(announcement.audience, 'parents');
    assert.equal(announcement.important, 1);
  } finally { await app.stop(); }
});
