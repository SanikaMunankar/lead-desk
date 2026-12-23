import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, migrate } from '../server/db.js';
import { createMailer } from '../server/lib/mailer.js';
import { runDigest, digestWindow } from '../server/lib/digest.js';

test('digest includes leads submitted late at night in IST', async () => {
  const db = openDb(':memory:');
  migrate(db);

  db.prepare(`
    INSERT INTO leads (name, email, message, created_at)
    VALUES (?, ?, ?, ?)
  `).run(
    'Late Night Lead',
    'late@test.example',
    'Submitted late at night',
    '2026-12-23T18:15:00.000Z'
  );

  const mailer = createMailer(db);

  const result = await runDigest(
    db,
    mailer,
    new Date('2026-12-24T03:30:00.000Z')
  );

  assert.equal(result.date, '2026-12-23');
  assert.equal(result.count, 1);
  assert.equal(result.leads[0].name, 'Late Night Lead');

  db.close();
});

test('digest window uses IST boundaries regardless of server timezone', () => {
  const now = new Date('2026-12-24T03:30:00.000Z');

  const { ymd, start, end } = digestWindow(now);

  assert.equal(ymd, '2026-12-23');
  assert.equal(start.toISOString(), '2026-12-22T18:30:00.000Z');
  assert.equal(end.toISOString(), '2026-12-23T18:29:59.999Z');
});