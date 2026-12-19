-- The first entry survives a readiness reset, re-confirmation and account
-- closure. A deleted account leaves an anonymous denominator row only.
CREATE TABLE first_ready (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid UNIQUE REFERENCES members ON DELETE SET NULL,
  first_at timestamptz NOT NULL
);
REVOKE ALL ON first_ready FROM PUBLIC;

CREATE FUNCTION remember_first_ready() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO first_ready(member_id,first_at)
  SELECT NEW.member_id,NEW.waiting_since FROM members
  WHERE id=NEW.member_id AND role='member' AND deleted_at IS NULL
  ON CONFLICT(member_id) DO NOTHING;
  RETURN NEW;
END $$;

CREATE TRIGGER first_readiness AFTER INSERT OR UPDATE ON readiness
  FOR EACH ROW WHEN (NEW.reconfirmed_at IS NOT NULL)
  EXECUTE FUNCTION remember_first_ready();

-- Earlier versions retained the original start of each existing wait,
-- including paused waits that currently lack a reconfirmation.
INSERT INTO first_ready(member_id,first_at)
 SELECT r.member_id,r.waiting_since FROM readiness r JOIN members m ON m.id=r.member_id
 WHERE m.role='member' AND m.deleted_at IS NULL
 ON CONFLICT(member_id) DO NOTHING;
