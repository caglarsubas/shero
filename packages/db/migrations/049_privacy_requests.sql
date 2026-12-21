-- A request routes the member to a safe next step. Support never receives
-- the underlying contact, profile, or any free-form case material.
CREATE TABLE privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  kind text NOT NULL, topic text NOT NULL,
  revision int NOT NULL DEFAULT 1,
  requested_at timestamptz NOT NULL,
  due_at timestamptz NOT NULL,
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES members ON DELETE SET NULL,
  resolved_at timestamptz,
  resolved_by uuid REFERENCES members ON DELETE SET NULL,
  resolution text,
  CHECK ((kind='access' AND topic='records') OR
         (kind='correction' AND topic IN ('profile','contact'))),
  CHECK (due_at>requested_at),
  CHECK ((revision=1 AND reviewed_at IS NULL) OR
         (revision IN (2,3) AND reviewed_at IS NOT NULL)),
  CHECK ((revision=3)=(resolved_at IS NOT NULL) AND
         (revision=3)=(resolution IS NOT NULL)),
  CHECK (resolution IN ('review_details','verify_contact','download_copy'))
);
CREATE UNIQUE INDEX one_pending_privacy_request
  ON privacy_requests(member_id,topic) WHERE resolved_at IS NULL;
CREATE INDEX privacy_inbox ON privacy_requests(due_at,id) WHERE resolved_at IS NULL;
