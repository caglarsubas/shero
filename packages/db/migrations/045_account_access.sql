-- A device handle identifies one login, never a cookie or session credential.
ALTER TABLE sessions
  ADD COLUMN device_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN device text NOT NULL DEFAULT 'Browser'
    CHECK (device IN ('Browser','iPhone','iPad','Android','Mac','Windows','Linux')),
  ADD COLUMN started_at timestamptz NOT NULL DEFAULT ops_now(),
  ADD UNIQUE (id,member_id);

-- Each A–J fixture has exactly two simulated choices per channel. Store
-- versions only. No real contact, destination, device token or phone number.
CREATE TABLE account_contacts (
  member_id uuid PRIMARY KEY REFERENCES members ON DELETE CASCADE,
  email_version int NOT NULL DEFAULT 1 CHECK (email_version>0),
  phone_version int NOT NULL DEFAULT 1 CHECK (phone_version>0)
);
CREATE FUNCTION seed_account_contacts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO account_contacts(member_id) VALUES(NEW.id);
  RETURN NEW;
END $$;
CREATE TRIGGER seed_account_contacts AFTER INSERT ON members
  FOR EACH ROW WHEN (NEW.role='member' AND NEW.actor ~ '^[A-J]$'
    AND NEW.deleted_at IS NULL AND NOT NEW.suspended)
  EXECUTE FUNCTION seed_account_contacts();
INSERT INTO account_contacts(member_id)
  SELECT id FROM members WHERE role='member' AND actor ~ '^[A-J]$'
    AND deleted_at IS NULL AND NOT suspended;

-- One in-flight attempt per browser. Unknown recovery recipients get an
-- indistinguishable receipt but never an owner or a usable inbox.
CREATE TABLE access_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL UNIQUE REFERENCES sessions ON DELETE CASCADE,
  member_id uuid REFERENCES account_contacts ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('recovery','email','phone')),
  email_version int,
  phone_version int,
  expires_at timestamptz NOT NULL,
  current_verified boolean NOT NULL DEFAULT false,
  inbox_nonce uuid,
  CHECK (purpose='recovery' OR member_id IS NOT NULL),
  CHECK (member_id IS NOT NULL OR inbox_nonce IS NULL),
  CHECK (purpose<>'recovery' OR NOT current_verified)
);
CREATE INDEX access_attempts_owner ON access_attempts(member_id);

CREATE TABLE sign_in_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id uuid NOT NULL REFERENCES account_contacts ON DELETE CASCADE,
  event text NOT NULL CHECK (event IN ('sign_in','recovered','revoked','change_email','change_phone')),
  device text NOT NULL CHECK (device IN ('Browser','iPhone','iPad','Android','Mac','Windows','Linux')),
  at timestamptz NOT NULL
);
CREATE INDEX recent_sign_ins ON sign_in_history(member_id,id DESC);

-- A local delivery receipt refers only to the prior version. Its notification
-- has no replacement, link, other member identifier or credentials.
CREATE TABLE account_notices (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id uuid NOT NULL REFERENCES account_contacts ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email','phone')),
  contact_version int NOT NULL CHECK (contact_version>0),
  event text NOT NULL CHECK (event IN ('recovered','contact_changed')),
  at timestamptz NOT NULL
);
CREATE INDEX recent_notices ON account_notices(member_id,id DESC);

CREATE TABLE recovery_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES account_contacts ON DELETE CASCADE,
  requested_at timestamptz NOT NULL DEFAULT ops_now(),
  reviewed_at timestamptz,
  reviewer_id uuid REFERENCES members,
  CHECK ((reviewed_at IS NULL)=(reviewer_id IS NULL))
);
CREATE UNIQUE INDEX one_open_recovery_review ON recovery_reviews(member_id)
  WHERE reviewed_at IS NULL;

-- Invalidation fixtures only. No device registration or number exchange API.
CREATE TABLE device_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES account_contacts ON DELETE CASCADE,
  session_id uuid NOT NULL,
  FOREIGN KEY (session_id,member_id) REFERENCES sessions(id,member_id) ON DELETE CASCADE
);
CREATE TABLE pending_number_exchanges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES account_contacts ON DELETE CASCADE,
  peer_id uuid NOT NULL REFERENCES account_contacts ON DELETE CASCADE,
  phone_version int NOT NULL DEFAULT 1 CHECK (phone_version>0),
  peer_phone_version int NOT NULL DEFAULT 1 CHECK (peer_phone_version>0),
  CHECK (member_id<>peer_id)
);

-- Normal deletion cascades through account_contacts, including both sides of
-- the exchange. Also fail closed for suspended and safety-only identities.
CREATE FUNCTION invalidate_account_access() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL OR NEW.role<>'member' OR OLD.actor IS DISTINCT FROM NEW.actor THEN
    DELETE FROM account_contacts WHERE member_id=NEW.id;
  ELSIF NEW.suspended THEN
    DELETE FROM access_attempts WHERE member_id=NEW.id;
    DELETE FROM pending_number_exchanges WHERE NEW.id IN(member_id,peer_id);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER invalidate_account_access AFTER UPDATE OF suspended,deleted_at,role,actor ON members
  FOR EACH ROW EXECUTE FUNCTION invalidate_account_access();
REVOKE ALL ON account_contacts,access_attempts,sign_in_history,account_notices,
  recovery_reviews,device_tokens,pending_number_exchanges FROM PUBLIC;
