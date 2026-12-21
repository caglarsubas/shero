-- Give every active member a lockable policy row, including pre-M24 owners.
-- A closed member's safety-only identity has no presentation or policy.
CREATE TABLE privacy_visibility (
  member_id uuid PRIMARY KEY REFERENCES members ON DELETE CASCADE,
  incognito boolean NOT NULL DEFAULT false,
  version int NOT NULL DEFAULT 0 CHECK(version >= 0)
);
CREATE FUNCTION seed_visibility() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO privacy_visibility(member_id) VALUES (NEW.id);
  RETURN NEW;
END $$;
CREATE TRIGGER seed_visibility AFTER INSERT ON members
  FOR EACH ROW WHEN (NEW.role='member' AND NEW.deleted_at IS NULL)
  EXECUTE FUNCTION seed_visibility();
INSERT INTO privacy_visibility(member_id)
  SELECT id FROM members WHERE role='member' AND deleted_at IS NULL;

-- One audience, one version of the pair and one policy epoch. The opaque
-- intent id shown to a member is never the other member's identifier.
CREATE TABLE privacy_approvals (
  member_id uuid NOT NULL REFERENCES privacy_visibility ON DELETE CASCADE,
  review_id uuid NOT NULL,
  version int NOT NULL CHECK(version > 0),
  cards_digest text NOT NULL,
  approved_at timestamptz NOT NULL,
  PRIMARY KEY (member_id,review_id),
  FOREIGN KEY (review_id,member_id) REFERENCES pair_intents(review_id,member_id) ON DELETE CASCADE
);

-- Record first delivery per presentation to the review team and per offer
-- to a member. No recipient identity, words, images or private decisions.
CREATE TABLE privacy_disclosures (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id uuid NOT NULL REFERENCES privacy_visibility ON DELETE CASCADE,
  audience text NOT NULL CHECK(audience IN ('reviewer','member')),
  receipt text NOT NULL,
  delivered_at timestamptz NOT NULL,
  photos int NOT NULL CHECK(photos BETWEEN 1 AND 3),
  items text[] NOT NULL,
  UNIQUE (member_id,audience,receipt)
);
CREATE INDEX disclosure_history ON privacy_disclosures(member_id,delivered_at DESC,id DESC);
REVOKE ALL ON privacy_visibility,privacy_approvals,privacy_disclosures FROM PUBLIC;
