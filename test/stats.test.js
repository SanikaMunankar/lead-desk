import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { startTestServer } from './helpers.js';

test('leads today count is shared across API instances', async () => {
  const db = openDb(':memory:');
  const clock = () => new Date('2026-12-24T03:30:00.000Z');

  const instanceA = await startTestServer({ db, clock });
  const instanceB = await startTestServer({ db, clock });

  try {
    // Submit a lead through the first API instance.
    const created = await instanceA.request('/api/leads', {
      method: 'POST',
      body: {
        name: 'Test Lead',
        email: 'test@example.com',
        message: 'Testing the counter',
      },
    });

    assert.equal(created.status, 201);

    // Check the counter through the second API instance.
    const stats = await instanceB.request('/api/stats');

    assert.equal(stats.status, 200);
    assert.equal(stats.body.leadsToday, 1);
  } finally {
    await instanceA.close();
    await instanceB.close();
    db.close();
  }
});

test('leads today count follows IST date boundaries', async () => {
  const db = openDb(':memory:');
  const clock = () => new Date('2026-12-24T00:15:00.000Z');

  const server = await startTestServer({ db, clock });

  try {
    const insertLead = db.prepare(`
      INSERT INTO leads (name, email, message, created_at)
      VALUES (?, ?, ?, ?)
    `);

    // Just before midnight in IST on December 23.
    insertLead.run('Previous Day', 'previous@test.example', 'Old lead',
      '2026-12-23T18:29:59.999Z');

    // Midnight in IST on December 24.
    insertLead.run('Today One', 'one@test.example', 'New lead',
      '2026-12-23T18:30:00.000Z');

    insertLead.run('Today Two', 'two@test.example', 'New lead',
      '2026-12-24T10:00:00.000Z');

    // Midnight in IST on December 25.
    insertLead.run('Next Day', 'next@test.example', 'Future lead',
      '2026-12-24T18:30:00.000Z');

    const stats = await server.request('/api/stats');

    assert.equal(stats.body.leadsToday, 2);
  } finally {
    await server.close();
    db.close();
  }
});