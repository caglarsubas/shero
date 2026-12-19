-- Explicit, private matching settings. No defaults inferred from an interview,
-- a photograph, invitation attribution, or another person's choices.
CREATE TABLE candidate_settings (
  member_id uuid PRIMARY KEY REFERENCES profiles(member_id) ON DELETE CASCADE,
  gender text NOT NULL CHECK (gender IN ('woman','man','nonbinary','agender','genderfluid')),
  partners text[] NOT NULL CHECK (
    cardinality(partners) BETWEEN 1 AND 5 AND
    partners <@ ARRAY['woman','man','nonbinary','agender','genderfluid']
  ),
  age int NOT NULL CHECK (age BETWEEN 18 AND 120),
  min_age int NOT NULL CHECK (min_age BETWEEN 18 AND 120),
  max_age int NOT NULL CHECK (max_age BETWEEN min_age AND 120),
  smokes text NOT NULL CHECK (smokes IN ('yes','no','unknown')),
  home_zone text NOT NULL CHECK (home_zone IN ('central','west','east')),
  zones text[] NOT NULL CHECK (
    cardinality(zones) BETWEEN 1 AND 3 AND zones <@ ARRAY['central','west','east']
  ),
  windows text[] NOT NULL CHECK (
    cardinality(windows) BETWEEN 1 AND 12 AND
    windows <@ ARRAY['mon_evening','tue_evening','wed_evening','thu_evening',
      'fri_evening','fri_late','sat_morning','sat_afternoon','sat_evening',
      'sun_morning','sun_afternoon','sun_evening']
  ),
  time_zone text NOT NULL CHECK (time_zone='America/New_York'),
  confirmed_at timestamptz NOT NULL
);
REVOKE ALL ON candidate_settings FROM PUBLIC;
