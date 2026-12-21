-- The current assignment must still authorize a queued offer at delivery.
-- Reassigning the batch back to the same person cannot revive stale offers.
ALTER TABLE review_batches ADD COLUMN assignment_version integer NOT NULL
  DEFAULT 1 CHECK (assignment_version > 0);
ALTER TABLE proposals ADD COLUMN assignment_version integer NOT NULL
  DEFAULT 1 CHECK (assignment_version > 0);

-- Preserve the original hold decision and its deadline. Resolution cannot
-- directly authorize release. A live hold leads to a separate review with
-- two fresh intent tokens. A lapsed review can only be retired.
CREATE TABLE review_hold_resolutions (
  held_review_id uuid PRIMARY KEY REFERENCES pair_reviews ON DELETE CASCADE,
  replacement_id uuid UNIQUE REFERENCES pair_reviews ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES members,
  held_version integer NOT NULL,
  rev_a integer NOT NULL,
  rev_b integer NOT NULL,
  resolved_at timestamptz NOT NULL,
  CHECK (held_review_id <> replacement_id)
);
REVOKE ALL ON review_hold_resolutions FROM PUBLIC;
