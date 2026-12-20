-- Retaining two spans after erasing a third must not turn one answer into
-- independent examples. This opaque ID never refers to a deleted turn.
ALTER TABLE turns ADD COLUMN occasion_id uuid NOT NULL DEFAULT gen_random_uuid();
