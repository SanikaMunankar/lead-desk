
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { startTestServer, addUser } from './helpers.js';

test('listing leads uses a fixed number of database queries', async () => {
  const db = openDb(':memory:');
  let queryCount = 0;

  const countedDb = new Proxy(db, {
    get(target, property) {
      if (property === 'prepare') {
        return (...args) => {
          queryCount++;
          return target.prepare(...args);
        };
      }

      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  const t = await startTestServer({ db: countedDb });

  try {
    addUser(db, { id: 1, role: 'admin', team: 'sales' });

    const insertLead = db.prepare(`
      INSERT INTO leads (name, email, message, team, owner_id)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (let i = 1; i <= 50; i++) {
      insertLead.run(
        `Lead ${i}`,
        `lead${i}@test.example`,
        'Test message',
        'sales',
        1,
      );
    }

    queryCount = 0;

    const res = await t.request('/api/leads', { userId: 1 });

    assert.equal(res.status, 200);
    assert.equal(res.body.length, 50);
    assert.ok(
      queryCount <= 2,
      `Expected at most 2 queries, but got ${queryCount}`,
    );
  } finally {
    await t.close();
    db.close();
  }
});
