-- Restore existing notes that were not copied by migration 003.
UPDATE notes
SET content = body
WHERE content IS NULL;