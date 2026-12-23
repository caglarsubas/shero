-- The existing assignment is the authority. Each separate, retained record
-- references a reviewed copy, never a new route into conversation history.
ALTER TABLE safety_case_access ADD COLUMN case_revision integer;
CREATE INDEX safety_opened ON safety_case_access(case_id,responder_id,case_revision) WHERE action='open';
CREATE TABLE safety_findings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 case_id uuid UNIQUE NOT NULL REFERENCES safety_cases ON DELETE CASCADE,
 source_id uuid NOT NULL,
 reviewer uuid NOT NULL REFERENCES members,
 revision integer NOT NULL,
 action text NOT NULL CHECK(action IN ('warn','restrict','suspend','close')),
 reason text NOT NULL CHECK(reason IN ('money','credentials','impersonation')),
 checked_attempt uuid,
 started_at timestamptz NOT NULL,
 ends_at timestamptz,
 FOREIGN KEY(case_id,source_id) REFERENCES case_evidence(case_id,source_id),
 CHECK((reason='impersonation')=(checked_attempt IS NOT NULL)),
 CHECK(CASE action
   WHEN 'restrict' THEN ends_at IS NOT NULL AND ends_at=started_at+interval '24 hours'
   WHEN 'suspend' THEN ends_at IS NOT NULL AND ends_at=started_at+interval '168 hours'
   ELSE ends_at IS NULL END)
);
CREATE TABLE safety_challenges (
 finding_id uuid PRIMARY KEY REFERENCES safety_findings ON DELETE CASCADE,
 reason text NOT NULL CHECK(reason IN ('context','mistaken','severity')),
 raised_at timestamptz NOT NULL,
 due_at timestamptz NOT NULL CHECK(due_at>raised_at)
);
CREATE TABLE safety_reconsiderations (
 finding_id uuid PRIMARY KEY REFERENCES safety_challenges ON DELETE CASCADE,
 reviewer uuid NOT NULL REFERENCES members,
 revision integer NOT NULL,
 outcome text NOT NULL CHECK(outcome IN ('insufficient','mistaken','supported')),
 decided_at timestamptz NOT NULL
);
REVOKE ALL ON safety_findings,safety_challenges,safety_reconsiderations FROM PUBLIC, shero_safety_reader;
CREATE INDEX safety_subject ON safety_cases(reported_id) WHERE reported_id IS NOT NULL;
-- A warning is advisory. An appeal alone never releases a restriction.
-- Apply the strongest remaining independent action at the point of use.
CREATE FUNCTION safety_hold(subject uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT f.action FROM safety_cases c JOIN safety_findings f ON f.case_id=c.id
 LEFT JOIN safety_reconsiderations d ON d.finding_id=f.id
 WHERE c.reported_id=subject AND f.action<>'warn'
 AND (f.ends_at IS NULL OR f.ends_at>ops_now())
 AND (d.outcome IS NULL OR d.outcome='supported')
 ORDER BY CASE f.action WHEN 'close' THEN 0 WHEN 'suspend' THEN 1 ELSE 2 END LIMIT 1
$$;
REVOKE ALL ON FUNCTION safety_hold(uuid) FROM PUBLIC;

-- Keep a subject's appeal distinct from a reporter's appeal on the same
-- case. The earlier outstanding clock wins. Opening it still needs duty.
CREATE OR REPLACE VIEW assigned_safety_tasks WITH (security_barrier=true) AS
 SELECT c.id,c.state,c.revision,c.urgent_reason,
   CASE WHEN c.state IN ('open','acknowledged','appealed') THEN least(c.due_at,q.due_at)
        ELSE coalesce(q.due_at,c.due_at) END AS due_at,
   q.due_at IS NOT NULL AS challenge_open
 FROM safety_cases c JOIN assigned_safety_cases a USING(id)
 LEFT JOIN (
  SELECT f.case_id,h.due_at FROM safety_findings f JOIN safety_challenges h ON h.finding_id=f.id
  LEFT JOIN safety_reconsiderations d ON d.finding_id=f.id WHERE d.finding_id IS NULL
 ) q ON q.case_id=c.id;
