-- Capture tokens are replaced on every fresh listening action. No raw audio
-- or partial transcript is stored. Counters are local rehearsal measurements.
ALTER TABLE interviews
  DROP CONSTRAINT interviews_mode_check,
  ADD CONSTRAINT interviews_input_mode CHECK(mode IN ('text','voice')),
  ADD COLUMN capture_id uuid,
  ADD COLUMN voice_state text NOT NULL DEFAULT 'idle' CHECK (voice_state IN (
    'idle','listening','thinking','missed','denied','disconnected','muted','interrupted','accepted')),
  ADD COLUMN voice_ms bigint NOT NULL DEFAULT 0 CHECK(voice_ms>=0),
  ADD COLUMN extension_start_ms bigint,
  ADD COLUMN misses integer NOT NULL DEFAULT 0 CHECK(misses>=0),
  ADD COLUMN missed_total integer NOT NULL DEFAULT 0,
  ADD COLUMN recovered_by_text integer NOT NULL DEFAULT 0,
  ADD COLUMN finished_at timestamptz,
  ADD CONSTRAINT current_capture CHECK (
    (capture_id IS NOT NULL) = (voice_state IN ('listening','thinking')) AND
    (capture_id IS NULL OR (mode='voice' AND status='active'))
  );
ALTER TABLE turns ADD COLUMN mode text NOT NULL DEFAULT 'text' CHECK(mode IN ('text','voice'));
