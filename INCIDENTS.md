# Incident Reports

## Bug 1: Late-Night Leads Missing from Daily Summary

**How it was found:**

Reviewed the daily digest implementation and tested it with a lead submitted late at night in IST. Also tested the digest date boundaries under different server timezones.

**Root cause:**

The digest window used a local-time date constructor for its start boundary, while the end boundary included an explicit IST offset. This made the calculation dependent on the server's local timezone.

**Fix:**

Changed the start boundary to use an explicit `+05:30` offset, ensuring that the digest window uses IST midnight regardless of the server timezone.

**Tests added:**

1. Verified that a late-night IST lead is included in the expected daily digest.
2. Verified that the digest window produces the correct IST boundaries when the server timezone is UTC.

**Note:** The production environment is documented as running in the Mumbai region with IST server time. The original late-night test passed under IST before the fix. Therefore, the timezone portability issue was demonstrated, but the exact reported production incident was not independently reproduced.

**Test result:** All tests passed.

## Bug 2: Leads Today Counter Resets on Live Site

**How it was found:**

Reviewed the `/api/stats` endpoint and tested two API instances sharing the same database.

**Root cause:**

The leads-today counter was stored in an in-memory JavaScript variable. Each API instance maintained its own counter, so different instances could return inconsistent values. Restarting an instance could also reset its counter.

**Fix:**

Removed the in-memory counter and changed the `/api/stats` endpoint to calculate today's lead count directly from the database using explicit IST date boundaries.

**Tests added:**

1. Verified that two API instances sharing the same database return a consistent leads-today count.
2. Verified that the count follows IST date boundaries and excludes leads from the previous and next days.

**Test result:** All tests passed.

## Bug 3: Leads List Performance

**How it was found:**

Reviewed the `GET /api/leads` endpoint and identified multiple database queries being executed for every lead. Added a performance regression test using 50 leads to measure the number of prepared queries.

**Root cause:**

The endpoint used an N+1 query pattern. It first fetched all leads, then executed separate queries for each lead's owner name and notes count. This caused unnecessary database round trips and increased response time.

**Fix:**

Replaced the individual queries with a single SQL query using `LEFT JOIN` for owner names and an aggregated subquery for notes counts. Used `COALESCE` to return zero when a lead has no notes.

**Test added:**

Verified that listing 50 leads uses no more than 2 prepared database queries, including the user lookup.

**Test result:** All 10 tests passed.

## Bug 4: Sales Manager Can See Accounts Leads

**How it was found:**

Reviewed the lead access-control logic and created a regression test with a Sales manager, one Sales lead, and one Accounts lead.

**Root cause:**

The `leadScope()` function treated admins and managers identically by returning an unrestricted query condition (`1 = 1`). This allowed managers to see leads belonging to other teams.

**Fix:**

Separated admin and manager permissions. Admins retain access to all leads, while managers are restricted to leads belonging to their own team.

**Test added:**

Verified that a Sales manager can see a Sales lead but cannot see an Accounts lead.

**Test result:** All 11 tests passed.

## Bug 5: Existing Notes Disappear After Migration

**How it was found:**

Reviewed migrations 002 and 003 and created a regression test that inserts a note before migration 003, then applies the subsequent migrations and checks whether the note content survives.

**Root cause:**

Migration 003 added a new `content` column but used `WHERE content IS NOT NULL` when copying data from `body`. Since the new column was NULL for existing records, the update skipped them.

**Fix:**

Added migration 004 (`004_restore_note_content.sql`) to copy existing note text from `body` into `content` wherever `content IS NULL`. Existing migrations were left unchanged.

**Test added:**

Verified that a note created before migration 003 retains its original text in the `content` column after all migrations are applied.

**Test result:** All 12 tests passed.

## Bug 6: Duplicate Leads and Thank-You Messages

**How it was found:**

Reviewed the public `POST /api/leads` endpoint and the embedded enquiry form. The form already generated and sent a `submission_id`, but the backend did not use it to prevent duplicate submissions. The thank-you email was also sent before the lead was inserted.

**Root cause:**

The backend did not enforce uniqueness for submission IDs. Repeated or simultaneous requests could therefore create multiple leads and send multiple thank-you messages.

**Fix:**

1. Added migration 005 (`005_unique_submission_id.sql`) to create a unique partial index on `submission_id`, allowing existing records with NULL IDs.
2. Changed the API to use `INSERT OR IGNORE` so duplicate submissions do not create another lead.
3. The API now sends a thank-you message only when a new lead is successfully created.
4. Repeated submissions return the existing lead ID without sending another thank-you message.

**Tests added:**

1. Verified that submitting the same ID twice creates only one lead and one thank-you message.
2. Verified that simultaneous requests with the same ID also create only one lead and one thank-you message.

**Test result:** All 14 tests passed.