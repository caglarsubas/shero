-- The account tombstone and this receipt are restricted operational records.
-- No actor letter, address, payload, provider response or safety detail here.
CREATE TABLE deletion_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL UNIQUE REFERENCES members DEFERRABLE INITIALLY DEFERRED,
  requested_at timestamptz NOT NULL,
  reconciled_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL,
  last_code text CHECK (last_code IN ('LOCAL_REVIEW','PROCESSOR_RETRY')),
  CHECK (reconciled_at IS NULL OR (reconciled_at>=requested_at AND last_code IS NULL))
);
CREATE INDEX pending_deletions ON deletion_receipts(next_attempt_at) WHERE reconciled_at IS NULL;

CREATE TYPE deletion_processor AS ENUM ('voice','photos','verification','reflection','notifications');
CREATE TABLE processor_deletions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL REFERENCES deletion_receipts ON DELETE CASCADE,
  processor deletion_processor NOT NULL,
  requested_at timestamptz NOT NULL,
  acknowledged_at timestamptz,
  removed integer CHECK(removed>=0),
  UNIQUE(receipt_id,processor),
  CHECK ((acknowledged_at IS NULL)=(removed IS NULL))
);

-- In-process processor emulator. A rehearsal can seed opaque object handles
-- that outlive a local cascade. It never stores any file or personal content.
CREATE TABLE simulated_processor_handles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members DEFERRABLE INITIALLY DEFERRED,
  processor deletion_processor NOT NULL
);
CREATE INDEX simulated_owner ON simulated_processor_handles(member_id,processor);
CREATE FUNCTION reject_late_processor_handle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM id FROM members WHERE id=NEW.member_id AND role='member' AND deleted_at IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'RETIRED_SUBJECT'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER no_late_processor_writes BEFORE INSERT OR UPDATE ON simulated_processor_handles
  FOR EACH ROW EXECUTE FUNCTION reject_late_processor_handle();
REVOKE ALL ON deletion_receipts,processor_deletions,simulated_processor_handles FROM PUBLIC;

-- Backfill requests for tombstones from earlier local rehearsals.
WITH existing AS (
  INSERT INTO deletion_receipts(member_id,requested_at,next_attempt_at)
    SELECT id,deleted_at,deleted_at FROM members WHERE role='member' AND deleted_at IS NOT NULL
    RETURNING id,requested_at
)
INSERT INTO processor_deletions(receipt_id,processor,requested_at)
  SELECT id,unnest(enum_range(NULL::deletion_processor)),requested_at FROM existing;
