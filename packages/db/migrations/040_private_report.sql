-- Older reflections have a single opening. Do not manufacture missing sources
-- or queue a new generation on upgrade.
ALTER TABLE report_runs ADD COLUMN schema_version smallint NOT NULL DEFAULT 1
    CHECK (schema_version IN (1,2));
ALTER TABLE report_runs ALTER COLUMN schema_version SET DEFAULT 2;
ALTER TABLE report_sections ADD COLUMN passages jsonb
    CHECK (passages IS NULL OR (jsonb_typeof(passages)='array' AND jsonb_array_length(passages)=10));
ALTER TABLE report_previews ADD COLUMN section_key text;

-- Carry only the owner's decisions across regeneration. Null values are
-- removal markers. Edits depend on the exact revision of every cited source.
ALTER TABLE report_heads ADD COLUMN passage_choices jsonb NOT NULL DEFAULT '{}'
    CHECK (jsonb_typeof(passage_choices)='object');
