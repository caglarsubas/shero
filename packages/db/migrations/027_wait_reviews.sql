-- Keep the latest check on the wait itself. Erasing readiness also erases
-- the check. No reviewer notes, rejection reason or member content is stored.
ALTER TABLE readiness
 ADD COLUMN wait_revision uuid NOT NULL DEFAULT gen_random_uuid(),
 ADD COLUMN wait_reviewed_at timestamptz,
 ADD COLUMN wait_reviewer uuid REFERENCES members,
 ADD CHECK ((wait_reviewed_at IS NULL) = (wait_reviewer IS NULL)),
 ADD CHECK (wait_reviewed_at IS NULL OR next_review_at IS NULL OR next_review_at > wait_reviewed_at);

-- Pause, a lost check or a closed proposal must not bring back an earlier
-- appointment when the member returns. Renewing a current wait preserves it.
CREATE FUNCTION refresh_wait_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.wait_revision := gen_random_uuid();
  IF NEW.reconfirmed_at IS NULL OR NEW.waiting_since <> OLD.waiting_since THEN
    NEW.wait_reviewed_at := NULL;
    NEW.wait_reviewer := NULL;
    NEW.next_review_at := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER refresh_wait_review BEFORE UPDATE ON readiness
  FOR EACH ROW EXECUTE FUNCTION refresh_wait_review();

-- Reuse the consent, evidence and verification gates on the restricted view.
CREATE VIEW wait_checks WITH (security_barrier=true) AS
 SELECT w.actor,w.waiting_since,r.reconfirmed_at,r.wait_reviewed_at,r.next_review_at,
        r.wait_revision,p.profile_revision
 FROM wait_queue w JOIN members m ON m.actor=w.actor
 JOIN readiness r ON r.member_id=m.id JOIN profiles p ON p.member_id=m.id
 WHERE NOT EXISTS (SELECT FROM member_slots s WHERE s.member_id=m.id);
REVOKE ALL ON wait_checks FROM PUBLIC;
GRANT SELECT ON wait_checks TO shero_wait_reader;
