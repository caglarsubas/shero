-- A flag is distinct from a pass. Keep disputed presentation versions
-- from being shown again. No claim text or reporter identity is needed.
CREATE TABLE accuracy_holds (
 member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 presentation_digest text NOT NULL,
 held_at timestamptz NOT NULL,
 PRIMARY KEY(member_id,presentation_digest)
);
REVOKE ALL ON accuracy_holds FROM PUBLIC;
