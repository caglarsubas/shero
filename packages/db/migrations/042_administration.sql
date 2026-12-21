-- Synthetic accounts retain one fixed role. A temporary grant may narrow
-- that authority, never change roles or mint a member/staff identity.
CREATE FUNCTION ops_now() RETURNS timestamptz LANGUAGE sql STABLE AS $$
 SELECT coalesce((SELECT instant FROM local_clock),statement_timestamp())
$$;
CREATE TABLE staff_terms (
 staff_id uuid PRIMARY KEY REFERENCES members ON DELETE CASCADE,
 assigned_role text NOT NULL,
 expires_at timestamptz NOT NULL,
 starts_at timestamptz,
 ends_at timestamptz,
 CHECK ((starts_at IS NULL)=(ends_at IS NULL)),
 CHECK (ends_at>starts_at)
);
CREATE FUNCTION local_staff_term() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.role<>'member' THEN
   INSERT INTO staff_terms(staff_id,assigned_role,expires_at) VALUES(NEW.id,NEW.role,ops_now()+interval '365 days');
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER seed_staff_term AFTER INSERT ON members FOR EACH ROW EXECUTE FUNCTION local_staff_term();
INSERT INTO staff_terms(staff_id,assigned_role,expires_at)
 SELECT id,role,ops_now()+interval '365 days' FROM members WHERE role<>'member';
INSERT INTO members(id,actor,role) SELECT '00000000-0000-4000-8000-000000000016','reviewer2','reviewer'
 WHERE EXISTS(SELECT FROM members WHERE actor='reviewer') ON CONFLICT DO NOTHING;

CREATE OR REPLACE VIEW eligible_responders AS
 SELECT m.id,m.actor FROM members m JOIN staff_terms t ON t.staff_id=m.id
 WHERE m.role='safety' AND m.actor IN ('safety','backup') AND t.assigned_role=m.role
 AND NOT m.suspended AND m.deleted_at IS NULL AND t.expires_at>ops_now();
CREATE OR REPLACE VIEW on_duty_responders AS
 SELECT r.* FROM eligible_responders r JOIN staff_terms t ON t.staff_id=r.id
 LEFT JOIN (SELECT * FROM operating_decisions ORDER BY revision DESC LIMIT 1) d ON true
 WHERE (t.starts_at IS NULL OR (t.starts_at<=ops_now() AND t.ends_at>ops_now()))
 AND CASE WHEN r.actor='safety' THEN coalesce(d.primary_available,true)
          ELSE coalesce(d.backup_available,true) END;

-- Each version is a complete settings snapshot, never a backup of staff
-- privileges, case assignments, evidence or the independent incident stop.
CREATE TABLE administration_log (
 version integer PRIMARY KEY CHECK(version>0),
 changed_by uuid NOT NULL REFERENCES members,
 at timestamptz NOT NULL,
 action text NOT NULL CHECK(action IN ('settings','rollback','access','shift')),
 actor text CHECK(actor IN ('safety','backup','reviewer','reviewer2')),
 detail text NOT NULL,
 batch_limit smallint NOT NULL CHECK(batch_limit BETWEEN 1 AND 5),
 opens smallint NOT NULL CHECK(opens>=0),
 closes smallint NOT NULL CHECK(closes<=24 AND closes>opens),
 releases boolean NOT NULL,
 reviewer text NOT NULL CHECK(reviewer IN ('reviewer','reviewer2'))
);
CREATE VIEW current_settings AS
 SELECT coalesce(l.version,0) AS revision,coalesce(l.batch_limit,5) AS batch_limit,
 coalesce(l.reviewer,'reviewer') AS reviewer, coalesce(l.opens,0) AS opens,
 coalesce(l.closes,24) AS closes,coalesce(l.releases,true) AS releases
 FROM (SELECT 1) x LEFT JOIN (SELECT * FROM administration_log ORDER BY version DESC LIMIT 1) l ON true;
-- A service day cannot reopen automatically, even if the worker was
-- offline through the entire closed interval. DC time accounts for DST.
CREATE VIEW service_window AS
 WITH boundary AS (
   SELECT max(changed) AT TIME ZONE 'America/New_York' AS last_start FROM (
     SELECT at AS changed FROM administration_log WHERE action IN ('settings','rollback')
     UNION ALL SELECT decided_at FROM operating_decisions WHERE action='resume') s
 ), local AS (SELECT ops_now() AT TIME ZONE 'America/New_York' AS moment)
 SELECT c.*, c.releases AND ((c.opens=0 AND c.closes=24) OR
    (extract(hour FROM moment)>=c.opens AND extract(hour FROM moment)<c.closes)) AS within_hours,
    c.opens=0 AND c.closes=24 OR last_start::date=moment::date AS same_day
 FROM current_settings c, boundary, local;

ALTER TABLE safety_cases ADD COLUMN offered_to uuid REFERENCES members;
CREATE TABLE safety_handoffs (
 case_id uuid NOT NULL REFERENCES safety_cases ON DELETE CASCADE,
 revision integer NOT NULL,
 by_staff uuid NOT NULL REFERENCES members,
 to_staff uuid NOT NULL REFERENCES members,
 action text NOT NULL CHECK (action IN ('handoff','accept','cancel','lapse')),
 at timestamptz NOT NULL,
 PRIMARY KEY(case_id,revision)
);
REVOKE ALL ON staff_terms,administration_log,current_settings,service_window,safety_handoffs FROM PUBLIC;
-- The sending responder keeps the case until the recipient acknowledges.
-- On an unplanned loss with no offer, M19 emergency failover still applies.
CREATE OR REPLACE FUNCTION route_uncovered_cases() RETURNS void LANGUAGE plpgsql AS $$
DECLARE target uuid := on_call_responder();
BEGIN
 WITH lapse AS (
   SELECT id,assigned_to,offered_to FROM safety_cases WHERE offered_to IS NOT NULL
    AND NOT EXISTS(SELECT FROM on_duty_responders r WHERE r.id=offered_to)
 ), cleared AS (
   UPDATE safety_cases c SET offered_to=NULL,revision=revision+1 FROM lapse l WHERE c.id=l.id
   RETURNING c.id,c.revision,l.assigned_to,l.offered_to)
 INSERT INTO safety_handoffs SELECT id,revision,assigned_to,offered_to,'lapse',ops_now() FROM cleared;
 UPDATE safety_cases c SET assigned_to=target,revision=revision+1
   WHERE state IN ('open','acknowledged','appealed') AND offered_to IS NULL
     AND assigned_to IS DISTINCT FROM target
     AND NOT EXISTS (SELECT FROM on_duty_responders r WHERE r.id=c.assigned_to);
 UPDATE verification_attempts v SET assigned_to=target
   WHERE appealed_at IS NOT NULL AND appeal_decision IS NULL AND superseded_at IS NULL
     AND assigned_to IS DISTINCT FROM target
     AND NOT EXISTS (SELECT FROM on_duty_responders r WHERE r.id=v.assigned_to);
END $$;
