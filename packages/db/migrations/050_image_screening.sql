-- EXT-07. A fixture has one current, server-generated revision. Neither a
-- successful identity check nor a sharing grant is a screening result.
ALTER TABLE member_photos ADD COLUMN screening_revision uuid NOT NULL DEFAULT gen_random_uuid();

CREATE TABLE image_screenings (
  revision uuid PRIMARY KEY,
  attempt uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  surface text NOT NULL CHECK (surface IN ('profile','chat','coaching')),
  photo_id uuid UNIQUE REFERENCES member_photos ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'held' CHECK (state IN ('held','pending','timeout','cancelled','complete')),
  requested_at timestamptz NOT NULL DEFAULT ops_now(),
  decided_at timestamptz,
  provider text,
  moderation text CHECK (moderation IN ('approved','rejected')),
  comparison text CHECK (comparison IN ('clear','match')),
  CHECK ((surface='profile')=(photo_id IS NOT NULL)),
  CHECK ((state='complete')=(decided_at IS NOT NULL)),
  CHECK ((state='complete')=(provider IS NOT NULL AND moderation IS NOT NULL AND comparison IS NOT NULL))
);
CREATE INDEX image_pending ON image_screenings(requested_at) WHERE state='pending';
REVOKE ALL ON image_screenings FROM PUBLIC;

-- Retain only opaque evidence of the simulated event, separate from the
-- member-owned copy. The report ticket is also the delivery idempotency key.
-- Nothing here references a member image, account, contact or real destination.
CREATE TABLE image_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision uuid UNIQUE NOT NULL,
  attempt uuid UNIQUE NOT NULL,
  surface text NOT NULL CHECK (surface IN ('profile','chat','coaching')),
  provider text NOT NULL,
  preserved_at timestamptz NOT NULL,
  escalated_to uuid REFERENCES members ON DELETE SET NULL,
  retry_at timestamptz
);
CREATE TABLE image_dispositions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid NOT NULL REFERENCES image_incidents,
  destination text NOT NULL CHECK (destination='synthetic-desk'),
  disposition text NOT NULL CHECK (disposition IN ('retry','reported')),
  recorded_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX one_image_report ON image_dispositions(incident_id) WHERE disposition='reported';
CREATE TABLE image_receipt_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  responder_id uuid NOT NULL REFERENCES members,
  accessed_at timestamptz NOT NULL
);
REVOKE ALL ON image_incidents, image_dispositions, image_receipt_access FROM PUBLIC;

-- Only a current pair of receipts can clear a profile fixture.
CREATE VIEW image_statuses WITH (security_barrier=true) AS
 SELECT f.id, f.member_id, f.screening_revision,
  CASE WHEN s.state='complete' AND s.provider='synthetic-image-v1'
      AND s.moderation='approved' AND s.comparison='clear'
      AND s.decided_at BETWEEN s.requested_at AND coalesce((SELECT instant FROM local_clock),statement_timestamp())
      AND NOT EXISTS (SELECT FROM image_incidents i WHERE i.revision=s.revision)
     THEN 'approved'
   WHEN s.state IN ('pending','held') THEN 'pending'
   ELSE 'unavailable' END AS status
 FROM member_photos f LEFT JOIN image_screenings s
   ON s.revision=f.screening_revision AND s.photo_id=f.id AND s.member_id=f.member_id;
REVOKE ALL ON image_statuses FROM PUBLIC;
CREATE FUNCTION image_status(f member_photos) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT coalesce((SELECT status FROM image_statuses WHERE id=f.id AND member_id=f.member_id
   AND screening_revision=f.screening_revision),'unavailable')
$$;
CREATE FUNCTION photo_cleared(f member_photos) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT image_status(f)='approved'
$$;
REVOKE ALL ON FUNCTION image_status(member_photos),photo_cleared(member_photos) FROM PUBLIC;

-- Even a replacement reusing the same photo ID at the same simulated
-- instant needs new checks and sharing consent. Reordering is unaffected.
CREATE FUNCTION quarantine_image() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.member_id<>OLD.member_id) THEN
   RAISE EXCEPTION 'Photo identity cannot change';
 END IF;
 NEW.screening_revision:=gen_random_uuid();
 WITH revoked AS (
   UPDATE permissions SET allowed=false,decided_at=ops_now()
    WHERE member_id=NEW.member_id AND purpose='photo_sharing' AND subject=NEW.id::text AND allowed
    RETURNING member_id,purpose,subject,allowed,decided_at
 )
 INSERT INTO consent_events(member_id,purpose,subject,allowed,decided_at) SELECT * FROM revoked;
 RETURN NEW;
END $$;
CREATE TRIGGER quarantine_image BEFORE INSERT OR UPDATE OF fixture,id,member_id,added_at,screening_revision
 ON member_photos FOR EACH ROW EXECUTE FUNCTION quarantine_image();

DROP TRIGGER invalidate_photo_evidence_on_change ON member_photos;
CREATE TRIGGER invalidate_photo_evidence_on_change
 AFTER INSERT OR DELETE OR UPDATE OF member_id,id,fixture,added_at,screening_revision ON member_photos
 FOR EACH ROW EXECUTE FUNCTION invalidate_photo_evidence();

CREATE FUNCTION hold_image() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
   DELETE FROM image_screenings WHERE revision=OLD.screening_revision;
   INSERT INTO setup_state(member_id,revision) VALUES (NEW.member_id,1)
     ON CONFLICT(member_id) DO UPDATE SET revision=setup_state.revision+1;
   UPDATE profiles SET profile_revision=profile_revision+1 WHERE member_id=NEW.member_id;
   DELETE FROM edit_previews WHERE member_id=NEW.member_id;
 END IF;
 INSERT INTO image_screenings(revision,member_id,surface,photo_id)
 VALUES(NEW.screening_revision,NEW.member_id,'profile',NEW.id);
 RETURN NEW;
END $$;
CREATE TRIGGER hold_image AFTER INSERT OR UPDATE OF fixture,id,member_id,added_at,screening_revision
 ON member_photos FOR EACH ROW EXECUTE FUNCTION hold_image();

-- A fresh grant cannot revive pending work, even at an identical timestamp.
CREATE FUNCTION cancel_image_checks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE image_screenings SET state='cancelled' WHERE member_id=OLD.member_id
    AND state IN ('held','pending','timeout');
 RETURN NULL;
END $$;
CREATE TRIGGER cancel_image_checks AFTER UPDATE OF allowed ON permissions
 FOR EACH ROW WHEN (OLD.purpose='processing' AND OLD.allowed AND NOT NEW.allowed)
 EXECUTE FUNCTION cancel_image_checks();

-- The migration runner processes these three pre-existing fictional
-- illustrations through the synthetic adapter in this transaction.
INSERT INTO image_screenings(revision,member_id,surface,photo_id)
 SELECT screening_revision,member_id,'profile',id FROM member_photos;

-- Preserve 032's restricted projection. The wait-only J fixture also
-- needs current screening, even if candidate settings are absent.
CREATE OR REPLACE VIEW wait_queue WITH (security_barrier=true) AS
 SELECT m.actor, r.waiting_since
 FROM members m JOIN readiness r ON r.member_id=m.id
 JOIN admissions a ON a.member_id=m.id JOIN invitations v ON v.member_id=m.id
 JOIN interviews i ON i.member_id=m.id
 CROSS JOIN (SELECT coalesce((SELECT instant FROM local_clock),clock_timestamp()) AS now) t
 WHERE m.role='member' AND NOT m.paused AND NOT m.suspended AND m.deleted_at IS NULL
   AND a.adult AND a.account_control AND a.area='dc' AND v.capacity AND v.redeemed_at<=t.now
   AND i.status='finished' AND i.finished_at<=t.now
   AND r.reconfirmed_at<=t.now AND r.reconfirmed_at>t.now-interval '168 hours'
   AND (SELECT count(*) FROM permissions g WHERE g.member_id=m.id AND g.subject=''
         AND g.purpose IN ('processing','verification') AND g.allowed AND g.decided_at<=t.now)=2
   AND (m.actor='J' OR EXISTS (
     SELECT FROM candidate_settings c JOIN permissions g USING(member_id)
     WHERE c.member_id=m.id AND g.purpose='candidate_matching' AND g.subject=''
       AND g.allowed AND g.decided_at BETWEEN c.confirmed_at AND t.now
   ))
   AND (SELECT count(*) FROM verification_checks WHERE member_id=m.id AND simulated)=3
   AND EXISTS (
     SELECT FROM member_photos f JOIN permissions g USING(member_id)
     JOIN image_statuses s ON s.id=f.id AND s.status='approved'
     WHERE f.member_id=m.id AND f.position=0 AND g.subject=f.id::text AND g.purpose='photo_sharing'
       AND g.allowed AND g.decided_at BETWEEN f.added_at AND t.now
   )
   AND (
     SELECT count(*) FILTER (WHERE f.field IN ('relationship_intent','availability','travel_limit'))=3
       AND bool_and(f.use_for_matching AND NOT f.private_only AND NOT f.conflict
         AND s.created_at<=t.now AND s.expires_at>t.now AND g.id IS NOT NULL)
     FROM facts f JOIN turns s ON s.member_id=f.member_id AND s.id=f.source_turn_id
     LEFT JOIN permissions g ON g.member_id=f.member_id AND g.purpose='matching'
       AND g.subject=f.id::text AND g.allowed AND g.decided_at BETWEEN f.confirmed_at AND t.now
       AND (g.valid_until IS NULL OR g.valid_until>t.now)
     WHERE f.member_id=m.id AND (f.strength='requirement'
       OR f.field IN ('relationship_intent','availability','travel_limit'))
   );
