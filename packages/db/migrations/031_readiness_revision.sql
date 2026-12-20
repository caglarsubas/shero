-- A fresh decision must refer to this search cycle, even when a pause and
-- return happen on the same clock tick without edits to the profile.
ALTER TABLE members ADD COLUMN readiness_revision uuid NOT NULL DEFAULT gen_random_uuid();
