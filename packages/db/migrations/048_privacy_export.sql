-- One export per login. A worker may prepare references, never a reusable
-- file, a public URL, or a snapshot of the member's text.
CREATE TABLE privacy_exports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES account_contacts ON DELETE CASCADE,
  session_id uuid NOT NULL UNIQUE,
  requested_at timestamptz NOT NULL DEFAULT ops_now(),
  expires_at timestamptz NOT NULL DEFAULT ops_now() + interval '10 minutes',
  ready_at timestamptz,
  downloaded_at timestamptz,
  manifest jsonb,
  FOREIGN KEY (session_id,member_id) REFERENCES sessions(id,member_id) ON DELETE CASCADE,
  CHECK (ready_at IS NULL OR ready_at < expires_at),
  CHECK (downloaded_at IS NULL OR (ready_at IS NOT NULL AND downloaded_at < expires_at)),
  CHECK (manifest IS NULL OR (ready_at IS NOT NULL AND downloaded_at IS NULL AND jsonb_typeof(manifest)='array'))
);
CREATE INDEX privacy_exports_owner ON privacy_exports(member_id);

-- A login may have only one outstanding proof, specific to one operation.
-- An export replacement destroys its previous download challenge.
CREATE TABLE privacy_export_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL UNIQUE,
  member_id uuid NOT NULL REFERENCES account_contacts ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('request','download')),
  export_id uuid REFERENCES privacy_exports ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  FOREIGN KEY (session_id,member_id) REFERENCES sessions(id,member_id) ON DELETE CASCADE,
  CHECK ((purpose='download') = (export_id IS NOT NULL))
);
CREATE INDEX privacy_export_challenges_owner ON privacy_export_challenges(member_id);

-- Session rotation reuses the session row, even on a new sign-in as the
-- same fictional member. A contact change also keeps the current login.
CREATE FUNCTION clear_session_exports() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM privacy_export_challenges WHERE session_id=OLD.id;
  DELETE FROM privacy_exports WHERE session_id=OLD.id;
  RETURN NEW;
END $$;
CREATE TRIGGER clear_session_exports BEFORE UPDATE OF member_id,token_hash,device_id ON sessions
  FOR EACH ROW WHEN (OLD.member_id IS NOT NULL) EXECUTE FUNCTION clear_session_exports();

CREATE FUNCTION clear_contact_exports() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM privacy_export_challenges WHERE member_id=OLD.member_id;
  DELETE FROM privacy_exports WHERE member_id=OLD.member_id;
  RETURN NEW;
END $$;
CREATE TRIGGER clear_contact_exports AFTER UPDATE OF email_version,phone_version ON account_contacts
  FOR EACH ROW EXECUTE FUNCTION clear_contact_exports();

-- Cancel the transactional outbox job on deletion, sign-out or replacement.
CREATE FUNCTION clear_export_job() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM job_effects WHERE event_id IN (
    SELECT event_id FROM outbox WHERE event_type='export.requested' AND aggregate_id=OLD.id);
  DELETE FROM outbox WHERE event_type='export.requested' AND aggregate_id=OLD.id;
  RETURN OLD;
END $$;
CREATE TRIGGER clear_export_job AFTER DELETE ON privacy_exports
  FOR EACH ROW EXECUTE FUNCTION clear_export_job();
REVOKE ALL ON privacy_exports,privacy_export_challenges FROM PUBLIC;
