
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb, migrate } from '../server/db.js';

test('migration preserves existing notes when adding content column', () => {
  const db = openDb(':memory:');

  try {
    db.exec(`
      CREATE TABLE schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `);

    // Apply migration 001.
    db.exec(readFileSync(new URL('../server/migrations/001_init.sql', import.meta.url), 'utf8'));
    db.prepare('INSERT INTO schema_migrations VALUES (?, ?)').run('001_init.sql', new Date().toISOString());

    // Apply migration 002.
    db.exec(readFileSync(new URL('../server/migrations/002_notes.sql', import.meta.url), 'utf8'));
    db.prepare('INSERT INTO schema_migrations VALUES (?, ?)').run('002_notes.sql', new Date().toISOString());

    // Create a note before migration 003.
    db.prepare(`
      INSERT INTO users (id, name, email, role, team)
      VALUES (1, 'Test User', 'test@test.example', 'admin', 'sales')
    `).run();

    const lead = db.prepare(`
      INSERT INTO leads (name, email, message)
      VALUES ('Test Lead', 'lead@test.example', 'Hello')
    `).run();

    db.prepare(`
      INSERT INTO notes (lead_id, author_id, body)
      VALUES (?, ?, ?)
    `).run(Number(lead.lastInsertRowid), 1, 'This is an existing note');

    // Apply migration 003, as production already has.
    db.exec(readFileSync(new URL('../server/migrations/003_notes_content.sql', import.meta.url), 'utf8'));
    db.prepare('INSERT INTO schema_migrations VALUES (?, ?)').run('003_notes_content.sql', new Date().toISOString());

    // Apply any new migrations, including our future migration 004.
    migrate(db);

    const note = db.prepare('SELECT body, content FROM notes').get();

    assert.equal(note.content, 'This is an existing note');
  } finally {
    db.close();
  }
});
