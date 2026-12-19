CREATE TABLE profiles (
  member_id uuid PRIMARY KEY REFERENCES members ON DELETE CASCADE,
  profile_revision integer NOT NULL DEFAULT 0 CHECK (profile_revision >= 0)
);

CREATE TABLE interviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL UNIQUE REFERENCES members ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('active','paused','finished')),
  revision integer NOT NULL DEFAULT 1,
  mode text NOT NULL DEFAULT 'text' CHECK (mode = 'text'),
  topic text NOT NULL,
  prompt text NOT NULL,
  covered text[] NOT NULL DEFAULT '{}',
  skipped text[] NOT NULL DEFAULT '{}',
  clarified text[] NOT NULL DEFAULT '{}',
  extended boolean NOT NULL DEFAULT false,
  active_ms bigint NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL,
  touched_at timestamptz NOT NULL,
  report_requested boolean,
  UNIQUE (member_id,id)
);

-- Keep delivery receipts separate from erasable evidence.
CREATE TABLE turn_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interview_id uuid NOT NULL REFERENCES interviews ON DELETE CASCADE,
  client_turn_id uuid NOT NULL,
  fingerprint text NOT NULL,
  UNIQUE (interview_id,client_turn_id)
);
CREATE TABLE turns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL,
  interview_id uuid NOT NULL,
  origin text NOT NULL CHECK (origin IN ('answer','correction','retained')),
  text text NOT NULL,
  fields text[] NOT NULL,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  ordinal bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE (member_id,id),
  FOREIGN KEY (member_id,interview_id) REFERENCES interviews(member_id,id) ON DELETE CASCADE
);

CREATE TABLE facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES profiles ON DELETE CASCADE,
  field text NOT NULL,
  subject text NOT NULL DEFAULT 'self' CHECK (subject = 'self'),
  value text NOT NULL,
  source_turn_id uuid NOT NULL,
  start_pos integer NOT NULL,
  end_pos integer NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  confirmed_at timestamptz,
  strength text NOT NULL DEFAULT 'preference' CHECK (strength IN ('requirement','preference')),
  use_for_matching boolean NOT NULL DEFAULT false,
  approved_wording text,
  private_only boolean NOT NULL,
  conflict boolean NOT NULL DEFAULT false,
  UNIQUE(member_id,field),
  CHECK(start_pos >= 0 AND end_pos > start_pos),
  CHECK (NOT (use_for_matching OR approved_wording IS NOT NULL)
         OR (confirmed_at IS NOT NULL AND NOT private_only AND NOT conflict)),
  FOREIGN KEY (member_id,source_turn_id) REFERENCES turns(member_id,id) ON DELETE CASCADE
);

CREATE TABLE edit_previews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES profiles ON DELETE CASCADE,
  base_revision integer NOT NULL,
  changes jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);
