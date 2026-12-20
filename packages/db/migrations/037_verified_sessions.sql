-- An old cookie has no evidence of a verified identity. Do not backfill it.
ALTER TABLE sessions
  ADD COLUMN auth_provider text,
  ADD COLUMN verified_role text,
  ADD COLUMN second_factor_at timestamptz;

-- One pending local sign-in per browser. The server resolves the target.
-- A fresh attempt replaces the previous one, even for the same actor.
CREATE TABLE session_challenges (
  session_id uuid PRIMARY KEY REFERENCES sessions ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  role text NOT NULL,
  approval uuid,
  expires_at timestamptz NOT NULL
);
ALTER TABLE session_receipts ADD COLUMN challenge_id uuid;

-- Do not allow reactivation of an old session after suspension or a role change.
CREATE FUNCTION invalidate_sign_in() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM session_challenges WHERE member_id=NEW.id;
  DELETE FROM sessions WHERE member_id=NEW.id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER invalidate_sign_in AFTER UPDATE OF actor,role,suspended,deleted_at ON members
  FOR EACH ROW WHEN (
    OLD.actor IS DISTINCT FROM NEW.actor OR OLD.role IS DISTINCT FROM NEW.role OR
    OLD.suspended IS DISTINCT FROM NEW.suspended OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at
  ) EXECUTE FUNCTION invalidate_sign_in();

-- No path parameters, payloads, secrets, session keys or member identities.
-- Case-specific evidence access stays in the restricted safety log.
CREATE TABLE staff_access_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  staff_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  event text NOT NULL CHECK(event IN ('factor_denied','signed_in','signed_out','denied','read','write')),
  scope text NOT NULL CHECK(scope IN ('session','reviews','operations','safety','other')),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON session_challenges,staff_access_log FROM PUBLIC;
