
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

test('repeated submission creates only one lead and one thank-you email', async () => {
  const t = await startTestServer();

  try {
    const submission = {
      name: 'Test Person',
      email: 'test@mail.example',
      message: 'Hello',
      submission_id: 'submission-123',
    };

    const first = await t.request('/api/leads', {
      method: 'POST',
      body: submission,
    });

    const second = await t.request('/api/leads', {
      method: 'POST',
      body: submission,
    });

    assert.equal(first.status, 201);
    assert.equal(second.status, 200);
    assert.equal(second.body.id, first.body.id);

    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);
  } finally {
    await t.close();
  }
});

test('simultaneous submissions with the same ID create only one lead and email', async () => {
  const t = await startTestServer();

  try {
    const submission = {
      name: 'Test Person',
      email: 'test@mail.example',
      message: 'Hello',
      submission_id: 'submission-456',
    };

    const responses = await Promise.all([
      t.request('/api/leads', { method: 'POST', body: submission }),
      t.request('/api/leads', { method: 'POST', body: submission }),
    ]);

    assert.ok(responses.every((res) => [200, 201].includes(res.status)));
    assert.equal(responses[0].body.id, responses[1].body.id);

    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);
  } finally {
    await t.close();
  }
});
