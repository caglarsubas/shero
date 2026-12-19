-- Only the current pause. No pair, partner identity, narrative or check-in
-- answer is attached. A pause by itself says nothing about a relationship.
CREATE TABLE private_pauses (
  member_id uuid PRIMARY KEY REFERENCES members ON DELETE CASCADE,
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  seeing_someone boolean NOT NULL DEFAULT false,
  requested_at timestamptz
);
REVOKE ALL ON private_pauses FROM PUBLIC;

INSERT INTO private_pauses(member_id)
  SELECT id FROM members WHERE paused AND role='member' AND deleted_at IS NULL;
