import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

test('health check responds', async () => {
  const t = await startTestServer();
  const res = await t.request('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });
  await t.close();
});

test('enquiry form creates a lead and sends a thank-you email', async () => {
  const t = await startTestServer();
  const res = await t.request('/api/leads', {
    method: 'POST',
    body: { name: 'Test Person', email: 'test@mail.example', message: 'Hello' },
  });
  assert.equal(res.status, 201);
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1);
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 1);
  await t.close();
});

test('enquiry form rejects a missing email', async () => {
  const t = await startTestServer();
  const res = await t.request('/api/leads', { method: 'POST', body: { name: 'A', message: 'Hi' } });
  assert.equal(res.status, 400);
  await t.close();
});

test('admin can list leads', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 1, role: 'admin', team: 'sales' });

  await t.request('/api/leads', {
    method: 'POST',
    body: { name: 'A', email: 'a@mail.example', message: 'Hi' },
  });

  const res = await t.request('/api/leads', { userId: 1 });

  assert.equal(res.status, 200);
  assert.equal(res.body.length, 1);

  await t.close();
});

test('admin can list leads with owner and notes count', async () => {
  const t = await startTestServer();

  try {
    addUser(t.db, { id: 1, role: 'admin', team: 'sales' });

    const lead = t.db.prepare(`
      INSERT INTO leads (name, email, message, team, owner_id)
      VALUES (?, ?, ?, ?, ?)
    `).run('Assigned Lead', 'assigned@test.example', 'Test message', 'sales', 1);

    t.db.prepare(`
      INSERT INTO notes (lead_id, author_id, body, content)
      VALUES (?, ?, ?, ?)
    `).run(Number(lead.lastInsertRowid), 1, 'First note', 'First note');

    const res = await t.request('/api/leads', { userId: 1 });

    assert.equal(res.status, 200);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].owner_name, 'User 1');
    assert.equal(res.body[0].notes_count, 1);
  } finally {
    await t.close();
  }
});


test('sales manager can only see sales leads', async () => {
  const t = await startTestServer();

  try {
    addUser(t.db, { id: 1, role: 'manager', team: 'sales' });

    await t.request('/api/leads', {
      method: 'POST',
      body: {
        name: 'Sales Lead',
        email: 'sales@test.example',
        message: 'Sales enquiry',
        team: 'sales',
      },
    });

    await t.request('/api/leads', {
      method: 'POST',
      body: {
        name: 'Accounts Lead',
        email: 'accounts@test.example',
        message: 'Accounts enquiry',
        team: 'accounts',
      },
    });

    const res = await t.request('/api/leads', { userId: 1 });

    assert.equal(res.status, 200);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].team, 'sales');
    assert.equal(res.body[0].name, 'Sales Lead');
  } finally {
    await t.close();
  }
});
