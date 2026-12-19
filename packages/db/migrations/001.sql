CREATE TABLE local_clock (
  singleton boolean primary key default true check(singleton),
  instant timestamptz NOT NULL
);
CREATE TABLE members (
  id uuid primary key,
  actor text unique NOT NULL,
  role text NOT NULL CHECK(role IN ('member','reviewer','support','safety','organizer')),
  paused boolean NOT NULL DEFAULT false,
  suspended boolean NOT NULL DEFAULT false
);
CREATE TABLE sessions (
  id uuid primary key DEFAULT gen_random_uuid(),
  token_hash text unique NOT NULL,
  member_id uuid REFERENCES members ON DELETE CASCADE,
  csrf uuid NOT NULL DEFAULT gen_random_uuid(),
  expires_at timestamptz NOT NULL
);
CREATE TABLE invitations (
  id uuid primary key DEFAULT gen_random_uuid(),
  member_id uuid unique NOT NULL REFERENCES members ON DELETE CASCADE,
  campaign text NOT NULL,
  code_hash text NOT NULL,
  capacity boolean NOT NULL,
  redeemed_at timestamptz
);
CREATE TABLE admissions (
  member_id uuid primary key REFERENCES members ON DELETE CASCADE,
  adult boolean, area text CHECK(area IN ('dc','outside')),
  account_control boolean NOT NULL DEFAULT false
);
CREATE TABLE waitlist (
  member_id uuid primary key REFERENCES members ON DELETE CASCADE,
  requested_at timestamptz NOT NULL
);
CREATE TABLE verification_checks (
  id uuid primary key DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  kind text NOT NULL CHECK(kind IN ('account','adult','photo')),
  simulated boolean NOT NULL DEFAULT true CHECK(simulated),
  unique(member_id,kind)
);
CREATE TABLE consent_events (
  id uuid primary key DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  purpose text NOT NULL,
  subject text NOT NULL,
  policy_version text NOT NULL DEFAULT 'local-1',
  allowed boolean NOT NULL,
  decided_at timestamptz NOT NULL
);
CREATE TABLE permissions (
  id uuid primary key DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  purpose text NOT NULL, subject text NOT NULL, allowed boolean NOT NULL,
  policy_version text NOT NULL DEFAULT 'local-1',
  decided_at timestamptz NOT NULL, unique(member_id,purpose,subject)
);
CREATE TABLE readiness (
  member_id uuid primary key REFERENCES members ON DELETE CASCADE,
  waiting_since timestamptz NOT NULL, reconfirmed_at timestamptz,
  next_review_at timestamptz, time_zone text NOT NULL DEFAULT 'America/New_York'
);
CREATE TABLE help_tickets (
  id uuid primary key DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  category text NOT NULL, created_at timestamptz NOT NULL
);
CREATE TABLE command_receipts (
  id uuid primary key DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  method text NOT NULL, path text NOT NULL, key text NOT NULL,
  fingerprint text NOT NULL, reference text, status int NOT NULL, occurred_at timestamptz NOT NULL,
  unique(member_id,method,path,key)
);
-- Only the synthetic waits queue can be read in the staff transaction.
DO $$ BEGIN
  CREATE ROLE shero_wait_reader NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
GRANT shero_wait_reader TO CURRENT_USER;
CREATE VIEW wait_queue AS
 SELECT actor,waiting_since FROM members m JOIN readiness r ON m.id=r.member_id
 JOIN permissions p ON p.member_id=m.id AND p.purpose='processing' AND p.subject='' AND p.allowed
 WHERE NOT paused AND NOT suspended;
GRANT USAGE ON SCHEMA public TO shero_wait_reader;
GRANT SELECT ON wait_queue TO shero_wait_reader;
