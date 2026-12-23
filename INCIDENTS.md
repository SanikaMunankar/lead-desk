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