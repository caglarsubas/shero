-- Service snapshots are an append-only audit of explicit rehearsal decisions.
-- The empty stream starts with the seeded, simulated primary and backup.
CREATE TABLE operating_decisions (
  revision integer PRIMARY KEY CHECK (revision > 0),
  decided_by uuid NOT NULL REFERENCES members,
  decided_at timestamptz NOT NULL,
  action text NOT NULL CHECK (action IN ('coverage','stop','shutdown','resume','urgent')),
  primary_available boolean NOT NULL,
  backup_available boolean NOT NULL,
  mode text NOT NULL CHECK (mode IN ('running','coverage','incident','shutdown')),
  CHECK (mode <> 'running' OR (primary_available AND backup_available))
);
-- A category-only intake has no associated conversation or accused account.
-- It still receives assignment, a response clock and a private appeal.
ALTER TABLE safety_cases
  ALTER COLUMN connection_id DROP NOT NULL,
  ALTER COLUMN reported_id DROP NOT NULL,
  ADD CHECK ((connection_id IS NULL) = (reported_id IS NULL)),
  ADD COLUMN revision integer NOT NULL DEFAULT 0 CHECK (revision>=0),
  ADD COLUMN state text NOT NULL DEFAULT 'open'
    CHECK (state IN ('open','acknowledged','resolved','appealed','upheld','reversed')),
  ADD COLUMN urgent_reason text CHECK (urgent_reason IN ('danger','underage','breach','removal')),
  ADD COLUMN due_at timestamptz;
UPDATE safety_cases c SET due_at=r.submitted_at + interval '24 hours'
 FROM safety_reports r WHERE c.id=r.id;
ALTER TABLE safety_cases ALTER COLUMN due_at SET NOT NULL;
INSERT INTO safety_cases (id,assigned_to,due_at)
 SELECT r.id,(SELECT id FROM members WHERE role='safety' AND deleted_at IS NULL ORDER BY suspended,id LIMIT 1),
        r.submitted_at + interval '24 hours'
 FROM safety_reports r WHERE NOT EXISTS (SELECT FROM safety_cases c WHERE c.id=r.id);

CREATE FUNCTION assign_safety_intake() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO safety_cases(id,assigned_to,due_at)
    VALUES(NEW.id,(SELECT id FROM members WHERE role='safety' AND deleted_at IS NULL ORDER BY suspended,id LIMIT 1),
           NEW.submitted_at + interval '24 hours');
  RETURN NEW;
END $$;
CREATE TRIGGER assign_safety_report AFTER INSERT ON safety_reports
  FOR EACH ROW EXECUTE FUNCTION assign_safety_intake();

-- No submitted text, target identity, messages, or reporter identity in staff
-- action history. Reporter appeals are attributed by their case alone.
CREATE TABLE safety_actions (
  case_id uuid NOT NULL REFERENCES safety_cases ON DELETE CASCADE,
  revision integer NOT NULL CHECK (revision>0),
  responder_id uuid REFERENCES members,
  action text NOT NULL CHECK (action IN ('acknowledge','urgent','resolve','appeal','uphold','reverse')),
  acted_at timestamptz NOT NULL,
  PRIMARY KEY(case_id,revision),
  CHECK ((action='appeal')=(responder_id IS NULL))
);
CREATE VIEW assigned_safety_tasks WITH (security_barrier=true) AS
 SELECT c.id,c.state,c.revision,c.urgent_reason,c.due_at
 FROM safety_cases c JOIN assigned_safety_cases a USING(id);
GRANT SELECT ON assigned_safety_tasks TO shero_safety_reader;
REVOKE ALL ON operating_decisions,safety_actions,assigned_safety_tasks FROM PUBLIC;
