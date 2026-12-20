-- The last date belongs to a member's private set of DC time windows.
-- A null date preserves existing weekly availability.
ALTER TABLE candidate_settings ADD COLUMN windows_through date
  CHECK (windows_through BETWEEN DATE '0001-01-01' AND DATE '9999-12-31');
