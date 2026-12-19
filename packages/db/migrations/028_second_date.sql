-- Private follow-up on the existing participant row. Null includes all
-- earlier check-ins. Neither a shared plan nor interest supplies an answer.
ALTER TABLE outcomes
  ADD COLUMN second_attendance text CHECK (second_attendance IN ('yes','not_yet','no','skip')),
  ADD COLUMN second_met_on date,
  ADD COLUMN second_answered_at timestamptz,
  ADD CHECK (second_attendance IS NULL OR attendance='yes'),
  ADD CHECK ((second_attendance IS NULL)=(second_answered_at IS NULL)),
  ADD CHECK ((second_attendance IS NOT DISTINCT FROM 'yes')=(second_met_on IS NOT NULL)),
  ADD CHECK (second_met_on IS NULL OR (
    second_met_on > met_on AND
    second_met_on <= (second_answered_at AT TIME ZONE 'America/New_York')::date
  ));
