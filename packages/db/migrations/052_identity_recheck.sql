-- Re-run only an authorized synthetic check. A separate random receipt scopes
-- the result to one assignment and revision. Retain no media or transcript.
CREATE TABLE safety_identity_checks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 case_id uuid NOT NULL REFERENCES safety_cases ON DELETE CASCADE,
 reviewer uuid NOT NULL REFERENCES members,
 revision integer NOT NULL,
 attempt_id uuid NOT NULL,
 checked_at timestamptz NOT NULL,
 UNIQUE(case_id,reviewer,revision,attempt_id)
);
REVOKE ALL ON safety_identity_checks FROM PUBLIC, shero_safety_reader;
