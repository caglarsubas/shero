-- Each synthetic batch has one lifetime release budget. Closing an offer
-- never restores capacity. A new batch requires a separate staffing decision.
CREATE TABLE review_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 staffed_by uuid NOT NULL REFERENCES members,
 current_batch boolean NOT NULL DEFAULT true,
 enabled boolean NOT NULL DEFAULT true,
 capacity smallint NOT NULL DEFAULT 5 CHECK(capacity BETWEEN 1 AND 5),
 released smallint NOT NULL DEFAULT 0 CHECK(released BETWEEN 0 AND capacity)
);
CREATE UNIQUE INDEX one_current_batch ON review_batches(current_batch) WHERE current_batch;
INSERT INTO review_batches(staffed_by) SELECT id FROM members WHERE actor='reviewer' AND role='reviewer';

-- Reference approved presentations by digest. Their words are always
-- recomposed from live grants, never served from a historical JSON snapshot.
CREATE TABLE pair_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 a uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 b uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 rev_a integer NOT NULL, rev_b integer NOT NULL,
 cards_digest text NOT NULL, policy text NOT NULL,
 version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL,
 valid_until timestamptz NOT NULL,
 state text NOT NULL CHECK(state IN ('waiting','held','released','stale')),
 reason text CHECK(reason IN ('clarify','fit','safety','intent')),
 reviewer_id uuid NOT NULL REFERENCES members,
 decided_at timestamptz,
 CHECK(a<b AND valid_until>created_at),
 UNIQUE(id,a,b)
);
CREATE UNIQUE INDEX one_current_review ON pair_reviews(a,b) WHERE state='waiting';
CREATE TABLE pair_intents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 review_id uuid NOT NULL, a uuid NOT NULL,b uuid NOT NULL,
 member_id uuid NOT NULL,
 confirmed_at timestamptz,
 CHECK(member_id IN (a,b)),
 UNIQUE(review_id,member_id),
 FOREIGN KEY(review_id,a,b) REFERENCES pair_reviews(id,a,b) ON DELETE CASCADE
);
CREATE TABLE proposals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 review_id uuid NOT NULL UNIQUE,
 batch_id uuid NOT NULL REFERENCES review_batches,
 a uuid NOT NULL,b uuid NOT NULL,
 state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','connected','closed')),
 released_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 closed_at timestamptz,
 close_reason text CHECK(close_reason IN ('pass','withdraw','flag','report','pause','block','stale','expired','deleted','connection_closed','stop')),
 CHECK((state='closed')=(closed_at IS NOT NULL) AND (state='closed')=(close_reason IS NOT NULL)),
 CHECK(expires_at = released_at + interval '48 hours'),
 UNIQUE(id,a,b),
 FOREIGN KEY(review_id,a,b) REFERENCES pair_reviews(id,a,b) ON DELETE CASCADE
);
CREATE TABLE proposal_cards (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 proposal_id uuid NOT NULL, a uuid NOT NULL,b uuid NOT NULL,
 member_id uuid NOT NULL CHECK(member_id IN (a,b)),
 presentation_digest text NOT NULL,
 UNIQUE(proposal_id,member_id),
 FOREIGN KEY(proposal_id,a,b) REFERENCES proposals(id,a,b) ON DELETE CASCADE
);
CREATE INDEX own_cards ON proposal_cards(member_id);
CREATE TABLE decisions (
 proposal_id uuid NOT NULL,member_id uuid NOT NULL,
 choice text NOT NULL CHECK(choice IN ('accept','pass','withdraw','flag','block','report')),
 reason text CHECK(choice='pass' AND reason IN ('fit','timing','other')),
 recorded_at timestamptz NOT NULL,
 PRIMARY KEY(proposal_id,member_id),
 FOREIGN KEY(proposal_id,member_id) REFERENCES proposal_cards(proposal_id,member_id) ON DELETE CASCADE
);
CREATE TABLE connections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 proposal_id uuid NOT NULL UNIQUE REFERENCES proposals ON DELETE CASCADE,
 opened_at timestamptz NOT NULL,closed_at timestamptz,
 UNIQUE(proposal_id,id)
);
CREATE TABLE member_slots (
 member_id uuid PRIMARY KEY,
 proposal_id uuid NOT NULL,
 connection_id uuid,
 FOREIGN KEY(proposal_id,member_id) REFERENCES proposal_cards(proposal_id,member_id) ON DELETE CASCADE,
 FOREIGN KEY(proposal_id,connection_id) REFERENCES connections(proposal_id,id) ON DELETE CASCADE
);
CREATE TABLE pair_exclusions (
 a uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 b uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 reason text NOT NULL CHECK(reason IN ('pass','flag','report')),
 recorded_at timestamptz NOT NULL,
 CHECK(a<b), PRIMARY KEY(a,b)
);
CREATE TABLE proposal_deliveries (
 event_id uuid PRIMARY KEY REFERENCES outbox,
 card_id uuid UNIQUE NOT NULL REFERENCES proposal_cards ON DELETE CASCADE,
 delivered_at timestamptz NOT NULL,
 alert boolean NOT NULL DEFAULT false
);
REVOKE ALL ON review_batches,pair_reviews,pair_intents,proposals,proposal_cards,
 decisions,connections,member_slots,pair_exclusions,proposal_deliveries FROM PUBLIC;

-- A private request is invalidated by a reservation, a pause or loss of
-- consent even if the same profile later becomes eligible again.
ALTER TABLE pair_intents ADD COLUMN invalidated boolean NOT NULL DEFAULT false;
