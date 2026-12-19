-- Public to the two connection participants only. Availability lives in
-- separate owner rows. A suggestion can use only a currently mutual option.
CREATE TABLE plans (
  connection_id uuid PRIMARY KEY REFERENCES connections ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
  suggested_by uuid REFERENCES members ON DELETE CASCADE,
  starts_at timestamptz,
  venue text,
  agreed_at timestamptz,
  CHECK ((suggested_by IS NULL)=(starts_at IS NULL)
     AND (starts_at IS NULL)=(venue IS NULL)
     AND (agreed_at IS NULL OR agreed_at<starts_at))
);
CREATE TABLE plan_offers (
  connection_id uuid NOT NULL REFERENCES plans ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  windows timestamptz[] NOT NULL CHECK (cardinality(windows) BETWEEN 1 AND 14),
  zones text[] NOT NULL CHECK (cardinality(zones) BETWEEN 1 AND 3
    AND zones <@ ARRAY['central','west','east']),
  reminder boolean NOT NULL DEFAULT false,
  PRIMARY KEY(connection_id,member_id)
);
-- No joint outcome or automatic message. Attendance and willingness are
-- two independent private answers, each tied to its reporting participant.
CREATE TABLE outcomes (
  connection_id uuid NOT NULL REFERENCES connections ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  revision integer NOT NULL CHECK(revision>0),
  attendance text NOT NULL CHECK(attendance IN ('yes','planning','rescheduled','no','skip')),
  met_on date,
  again text CHECK(again IN ('yes','no','unsure','skip')),
  impression text CHECK(length(impression) BETWEEN 1 AND 240),
  suggestion text CHECK(suggestion IN ('pending','dismissed')),
  answered_at timestamptz NOT NULL,
  feedback_at timestamptz,
  PRIMARY KEY(connection_id,member_id),
  CHECK ((attendance='yes')=(met_on IS NOT NULL)),
  CHECK (again IS NULL OR attendance='yes'),
  CHECK ((again IS NULL)=(feedback_at IS NULL)),
  CHECK (impression IS NULL OR again IS NOT NULL),
  CHECK (suggestion IS NULL OR impression IS NOT NULL)
);
-- The one permitted update is a private planning preference. The revision
-- remains even after forgetting, so a stale browser cannot reapprove it.
CREATE TABLE venue_preferences (
  member_id uuid PRIMARY KEY REFERENCES members ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
  quiet text CHECK(quiet IN ('prefer','require')),
  source_id uuid,
  CHECK ((source_id IS NULL)=(quiet IS NULL)),
  FOREIGN KEY(source_id,member_id) REFERENCES outcomes(connection_id,member_id) ON DELETE CASCADE
);
REVOKE ALL ON plans,plan_offers,outcomes,venue_preferences FROM PUBLIC;
