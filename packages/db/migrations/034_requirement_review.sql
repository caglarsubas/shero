-- No fact, field, count or source survives in this reminder. Removing the
-- member also removes the profile. Existing readiness never implies consent
-- to resume after a future firm requirement expires.
ALTER TABLE profiles ADD COLUMN needs_requirement_review boolean NOT NULL DEFAULT false;
