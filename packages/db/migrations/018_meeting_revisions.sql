-- Private counters survive removal or replacement of an offer. Only the
-- participant's own counter contributes to their optimistic write token.
CREATE TABLE plan_reminder_revisions (
  connection_id uuid NOT NULL REFERENCES plans ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  PRIMARY KEY (connection_id,member_id)
);
-- Invalidate previously issued tokens (shared revision * 2 + on/off bit).
INSERT INTO plan_reminder_revisions(connection_id,member_id,revision)
  SELECT connection_id,member_id,2 FROM plan_offers;
REVOKE ALL ON plan_reminder_revisions FROM PUBLIC;
