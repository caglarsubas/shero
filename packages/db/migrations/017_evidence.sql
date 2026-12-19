-- Connection reports have separate, retained copies. Deleting chat cannot
-- erase selected evidence or make unselected messages available to a case.
CREATE TABLE safety_cases (
  id uuid PRIMARY KEY REFERENCES safety_reports ON DELETE CASCADE,
  connection_id uuid NOT NULL,
  reported_id uuid NOT NULL REFERENCES members DEFERRABLE INITIALLY DEFERRED,
  assigned_to uuid REFERENCES members DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX safety_assignments ON safety_cases(assigned_to);
CREATE TABLE case_evidence (
  case_id uuid NOT NULL REFERENCES safety_cases ON DELETE CASCADE,
  source_id uuid NOT NULL,
  source_sequence bigint NOT NULL,
  reporter boolean NOT NULL,
  body text NOT NULL CHECK(length(body)>0),
  sent_at timestamptz NOT NULL,
  PRIMARY KEY(case_id,source_id)
);

-- The access trail contains opaque references only. It remains separate
-- from matching, product telemetry, messages and the evidence itself.
CREATE TABLE safety_case_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  responder_id uuid NOT NULL REFERENCES members DEFERRABLE INITIALLY DEFERRED,
  case_id uuid,
  action text NOT NULL CHECK(action IN ('list','open')),
  accessed_at timestamptz NOT NULL,
  CHECK((action='list')=(case_id IS NULL))
);
REVOKE ALL ON safety_cases,case_evidence,safety_case_access FROM PUBLIC;

-- The application binds the authenticated actor to the transaction before
-- entering this role. It never grants the reader access to base tables.
DO $$ BEGIN
  CREATE ROLE shero_safety_reader NOLOGIN;
EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
END $$;
GRANT shero_safety_reader TO CURRENT_USER;
CREATE VIEW assigned_safety_cases WITH (security_barrier=true) AS
 SELECT c.id,r.category,r.submitted_at
 FROM safety_cases c JOIN safety_reports r ON r.id=c.id
 JOIN members m ON m.id=c.assigned_to AND m.role='safety'
 WHERE c.assigned_to=nullif(current_setting('shero.responder',true),'')::uuid
   AND NOT m.suspended AND m.deleted_at IS NULL;
CREATE VIEW assigned_safety_evidence WITH (security_barrier=true) AS
 SELECT e.case_id,e.reporter,e.body AS text,e.sent_at,
   row_number() OVER (PARTITION BY e.case_id ORDER BY e.source_sequence) AS position
 FROM case_evidence e JOIN assigned_safety_cases c ON c.id=e.case_id;
GRANT USAGE ON SCHEMA public TO shero_safety_reader;
GRANT SELECT ON assigned_safety_cases,assigned_safety_evidence TO shero_safety_reader;
