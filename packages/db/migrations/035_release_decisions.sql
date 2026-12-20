-- One staff decision per review, committed with the action. No backfill:
-- the previous policy did not record evidence of every release check.
CREATE TABLE pair_review_decisions (
  review_id uuid PRIMARY KEY REFERENCES pair_reviews ON DELETE CASCADE,
  proposal_id uuid UNIQUE REFERENCES proposals ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES members,
  policy text NOT NULL,
  rev_a integer NOT NULL,
  rev_b integer NOT NULL,
  review_version integer NOT NULL,
  action text NOT NULL CHECK (action IN ('hold','release')),
  decided_at timestamptz NOT NULL,
  released_at timestamptz,
  outcomes text[] NOT NULL,
  CHECK (
    (action='hold' AND proposal_id IS NULL AND released_at IS NULL
      AND cardinality(outcomes)=0)
    OR
    (action='release' AND proposal_id IS NOT NULL AND released_at IS NOT NULL
      AND released_at=decided_at AND cardinality(outcomes)>0)
  )
);
REVOKE ALL ON pair_review_decisions FROM PUBLIC;
