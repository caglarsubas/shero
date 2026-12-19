-- Retain a demo identity tombstone so a repeat seed cannot reopen an account.
ALTER TABLE members ADD COLUMN deleted_at timestamptz;
ALTER TABLE invitations ADD COLUMN via_link boolean NOT NULL DEFAULT false;

-- Safety intake is isolated from bug reports. It contains only a fixed category
-- and the reporter, never the member's conversation, media or profile.
CREATE TABLE safety_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES members DEFERRABLE INITIALLY DEFERRED,
  category text NOT NULL CHECK(category IN ('impersonation','harassment','scam','other')),
  submitted_at timestamptz NOT NULL
);
CREATE TABLE blocks (
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  created_at timestamptz NOT NULL,
  PRIMARY KEY(member_id,blocked_id),
  CHECK(member_id <> blocked_id)
);
CREATE TABLE local_inbox (
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  run_id uuid PRIMARY KEY,
  event_id uuid NOT NULL UNIQUE REFERENCES outbox,
  delivered_at timestamptz NOT NULL,
  body text NOT NULL CHECK(body='You have an update from Shero.'),
  FOREIGN KEY(member_id,run_id) REFERENCES report_runs(member_id,id) ON DELETE CASCADE
);
REVOKE ALL ON blocks,safety_reports,local_inbox FROM PUBLIC;

-- Only report actual, currently authorized, fresh waits to the reviewer.
CREATE OR REPLACE VIEW wait_queue AS
 SELECT actor, waiting_since FROM members m JOIN readiness r ON r.member_id=m.id
 JOIN permissions p ON p.member_id=m.id AND p.purpose='processing' AND p.subject='' AND p.allowed
 CROSS JOIN (SELECT coalesce((SELECT instant FROM local_clock),clock_timestamp()) AS now) t
 WHERE NOT paused AND NOT suspended AND deleted_at IS NULL
 AND r.reconfirmed_at > t.now - interval '7 days'
 AND (SELECT count(*) FROM verification_checks WHERE member_id=m.id AND simulated)=3
 AND (SELECT count(*) FROM facts f JOIN turns s ON s.member_id=f.member_id AND s.id=f.source_turn_id
      WHERE f.member_id=m.id AND f.field IN ('relationship_intent','availability','travel_limit')
       AND f.use_for_matching AND f.confirmed_at IS NOT NULL AND s.expires_at>t.now)=3;
