-- All images and checks in this rehearsal are synthetic. No photo bytes,
-- verification media, addresses, or identity documents are accepted.
CREATE TABLE setup_state (
 member_id uuid PRIMARY KEY REFERENCES members ON DELETE CASCADE,
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 community_revision integer NOT NULL DEFAULT 0 CHECK(community_revision>=0),
 community_skipped boolean NOT NULL DEFAULT false
);

CREATE TABLE member_photos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 fixture text NOT NULL CHECK(fixture IN ('park','studio','coast')),
 position integer NOT NULL CHECK(position BETWEEN 0 AND 2),
 added_at timestamptz NOT NULL,
 UNIQUE(member_id,fixture),
 UNIQUE(member_id,position) DEFERRABLE INITIALLY DEFERRED
);

-- A provider receipt identifies a separate verification attempt. The member
-- never receives its identifier and it never enters photo or report inputs.
CREATE TABLE verification_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 attempt integer NOT NULL CHECK(attempt>0),
 state text NOT NULL CHECK(state IN ('pending','failed_capture','pass')),
 requested_at timestamptz NOT NULL,
 decided_at timestamptz,
 appealed_at timestamptz,
 superseded_at timestamptz,
 UNIQUE(member_id,attempt),
 CHECK((state='pending')=(decided_at IS NULL)),
 CHECK(appealed_at IS NULL OR state='failed_capture')
);
CREATE UNIQUE INDEX current_verification ON verification_attempts(member_id) WHERE superseded_at IS NULL;

CREATE TABLE community_claims (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 community_id text NOT NULL CHECK(community_id='dc-walks'),
 joined_at timestamptz NOT NULL,
 revoked_at timestamptz,
 UNIQUE(member_id,community_id)
);
-- Neither beliefs nor private text belong in this table or its consumers.
CREATE TABLE private_values (
 member_id uuid PRIMARY KEY REFERENCES members ON DELETE CASCADE,
 alignment text NOT NULL CHECK(alignment IN ('important','flexible','unsure')),
 updated_at timestamptz NOT NULL
);
REVOKE ALL ON setup_state, member_photos, verification_attempts, community_claims, private_values FROM PUBLIC;

-- M1 databases may already contain J, the sole fictional approved wait fixture.
-- Supply its demonstration lead without inferring consent for any other actor.
WITH seeded AS (
 INSERT INTO member_photos (member_id,fixture,position,added_at)
 SELECT m.id,'park',0,now() FROM members m WHERE m.actor='J' AND
   (SELECT count(*) FROM verification_checks v WHERE v.member_id=m.id AND v.simulated)=3
 RETURNING member_id,id
), choices AS (
 INSERT INTO consent_events(member_id,purpose,subject,allowed,decided_at)
 SELECT member_id,'photo_sharing',id::text,true,now() FROM seeded
 UNION ALL SELECT member_id,'verification','',true,now() FROM seeded
 RETURNING member_id,purpose,subject,allowed,decided_at
)
INSERT INTO permissions(member_id,purpose,subject,allowed,decided_at)
 SELECT member_id,purpose,subject,allowed,decided_at FROM choices;
