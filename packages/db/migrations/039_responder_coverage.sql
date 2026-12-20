-- The rehearsal uses two distinct safety accounts. Keep existing primary,
-- organizer and member fixture IDs stable in databases that were already seeded.
INSERT INTO members(id,actor,role)
 SELECT '00000000-0000-4000-8000-000000000015','backup','safety'
 WHERE EXISTS (SELECT FROM members WHERE actor='safety')
   AND NOT EXISTS (SELECT FROM members WHERE actor='backup');

CREATE VIEW eligible_responders AS
 SELECT id,actor FROM members
 WHERE role='safety' AND actor IN ('safety','backup')
   AND NOT suspended AND deleted_at IS NULL;

CREATE VIEW on_duty_responders AS
 SELECT r.* FROM eligible_responders r
 LEFT JOIN (SELECT * FROM operating_decisions ORDER BY revision DESC LIMIT 1) d ON true
 WHERE CASE WHEN r.actor='safety' THEN coalesce(d.primary_available,true)
            ELSE coalesce(d.backup_available,true) END;

CREATE FUNCTION on_call_responder() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT id FROM on_duty_responders ORDER BY actor='safety' DESC LIMIT 1
$$;

CREATE OR REPLACE FUNCTION assign_safety_intake() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO safety_cases(id,assigned_to,due_at)
    VALUES(NEW.id,on_call_responder(),NEW.submitted_at + interval '24 hours');
  RETURN NEW;
END $$;

-- Never expose even historical evidence to a responder while off duty.
-- The existing task and selected-evidence views both use this barrier.
CREATE OR REPLACE VIEW assigned_safety_cases WITH (security_barrier=true) AS
 SELECT c.id,r.category,r.submitted_at
 FROM safety_cases c JOIN safety_reports r ON r.id=c.id
 JOIN on_duty_responders m ON m.id=c.assigned_to
 WHERE c.assigned_to=nullif(current_setting('shero.responder',true),'')::uuid;

-- Keep assignments separate from evidence, case actions and read audit.
CREATE TABLE safety_assignments_log (
  case_id uuid NOT NULL REFERENCES safety_cases ON DELETE CASCADE,
  case_revision integer NOT NULL,
  previous_responder uuid REFERENCES members,
  responder_id uuid REFERENCES members,
  assigned_at timestamptz NOT NULL,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid()
);
CREATE FUNCTION log_safety_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' OR NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
    INSERT INTO safety_assignments_log(case_id,case_revision,previous_responder,responder_id,assigned_at)
    VALUES(NEW.id,NEW.revision,OLD.assigned_to,NEW.assigned_to,
      coalesce((SELECT instant FROM local_clock),clock_timestamp()));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER log_assignment AFTER INSERT OR UPDATE OF assigned_to ON safety_cases
 FOR EACH ROW EXECUTE FUNCTION log_safety_assignment();

-- Keep active assignments when the responder is still on duty. An outage
-- neither reveals sealed cases nor extends the response deadline.
CREATE FUNCTION route_uncovered_cases() RETURNS void LANGUAGE plpgsql AS $$
DECLARE target uuid := on_call_responder();
BEGIN
  UPDATE safety_cases c SET assigned_to=target,revision=revision+1
   WHERE state IN ('open','acknowledged','appealed')
     AND assigned_to IS DISTINCT FROM target
     AND NOT EXISTS (SELECT FROM on_duty_responders r WHERE r.id=c.assigned_to);
  UPDATE verification_attempts v SET assigned_to=target
   WHERE appealed_at IS NOT NULL AND appeal_decision IS NULL AND superseded_at IS NULL
     AND assigned_to IS DISTINCT FROM target
     AND NOT EXISTS (SELECT FROM on_duty_responders r WHERE r.id=v.assigned_to);
END $$;

CREATE FUNCTION coverage_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM route_uncovered_cases();
  RETURN NEW;
END $$;
CREATE TRIGGER route_cases AFTER INSERT ON operating_decisions
 FOR EACH ROW WHEN (NEW.action='coverage') EXECUTE FUNCTION coverage_changed();

-- A responder losing account access is also a coverage loss. Distinguish
-- automatic stops from staff decisions and require an explicit restart.
ALTER TABLE operating_decisions
 ALTER COLUMN decided_by DROP NOT NULL,
 ADD COLUMN lost_responder uuid REFERENCES members,
 ADD CHECK ((decided_by IS NOT NULL AND lost_responder IS NULL) OR
            (decided_by IS NULL AND lost_responder IS NOT NULL AND action='coverage' AND mode<>'running'));

CREATE FUNCTION responder_lost() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(7331,22);
  INSERT INTO operating_decisions
    (revision,decided_at,lost_responder,action,primary_available,backup_available,mode)
  SELECT coalesce(d.revision,0)+1,coalesce((SELECT instant FROM local_clock),clock_timestamp()),
    OLD.id,'coverage',coalesce(d.primary_available,true) AND OLD.actor<>'safety',
    coalesce(d.backup_available,true) AND OLD.actor<>'backup',
    CASE WHEN d.mode IN ('shutdown','incident') THEN d.mode ELSE 'coverage' END
  FROM (SELECT 1) x LEFT JOIN (SELECT * FROM operating_decisions ORDER BY revision DESC LIMIT 1) d ON true;
  RETURN NEW;
END $$;
CREATE TRIGGER lost_coverage AFTER UPDATE OF role,suspended,deleted_at,actor ON members
 FOR EACH ROW WHEN (OLD.actor IN ('safety','backup') AND OLD.role='safety'
  AND OLD.deleted_at IS NULL AND NOT OLD.suspended
  AND (NEW.role<>'safety' OR NEW.suspended OR NEW.deleted_at IS NOT NULL OR NEW.actor<>OLD.actor))
 EXECUTE FUNCTION responder_lost();

REVOKE ALL ON eligible_responders,on_duty_responders,safety_assignments_log FROM PUBLIC;
REVOKE ALL ON FUNCTION on_call_responder(),route_uncovered_cases(),log_safety_assignment(),
 coverage_changed(),responder_lost() FROM PUBLIC;

SELECT route_uncovered_cases();
