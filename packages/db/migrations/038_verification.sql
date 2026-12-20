-- A photo revision changes on a new or removed asset, never on reordering
-- or a disclosure choice. Older local approvals keep their original status.
ALTER TABLE members ADD COLUMN verification_media_version integer NOT NULL DEFAULT 0
 CHECK (verification_media_version>=0);
UPDATE members SET verification_media_version=1
 WHERE EXISTS (SELECT FROM member_photos WHERE member_id=members.id);

ALTER TABLE verification_attempts
 ADD COLUMN provider text NOT NULL DEFAULT 'synthetic-checks-v1',
 ADD COLUMN media_version integer CHECK (media_version>0),
 ADD COLUMN appeal_id uuid UNIQUE,
 ADD COLUMN assigned_to uuid REFERENCES members,
 ADD COLUMN appeal_decision text CHECK (appeal_decision IN ('approved','retry_required')),
 ADD COLUMN appeal_decided_at timestamptz,
 ADD CHECK ((appeal_decided_at IS NULL)=(appeal_decision IS NULL)),
 ADD CHECK (appeal_decision IS NULL OR (appeal_id IS NOT NULL AND assigned_to IS NOT NULL)),
 ADD UNIQUE (member_id,id);

-- No v1 callback is accepted. Pending v1 captures need a new request.
-- Keep an already requested local review attached to the same photo set.
UPDATE verification_attempts SET superseded_at=requested_at
 WHERE state='pending' AND superseded_at IS NULL;
UPDATE verification_attempts SET media_version=1
 WHERE superseded_at IS NULL AND EXISTS
  (SELECT FROM member_photos WHERE member_id=verification_attempts.member_id);
UPDATE verification_attempts SET appeal_id=gen_random_uuid() WHERE appealed_at IS NOT NULL;
ALTER TABLE verification_attempts
 ADD CHECK ((appealed_at IS NULL)=(appeal_id IS NULL)),
 ADD CHECK (provider='synthetic-checks-v1' OR media_version IS NOT NULL);

-- Each positive receipt is separate. No member, visual or document data
-- is provided to reviewers. The original J seed and pre-upgrade checks have
-- no v2 source. Never invent one on migration.
ALTER TABLE verification_checks
 ADD COLUMN attempt_id uuid,
 ADD FOREIGN KEY (member_id,attempt_id) REFERENCES verification_attempts(member_id,id) ON DELETE CASCADE;

CREATE TABLE verification_access (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 responder_id uuid NOT NULL REFERENCES members,
 appeal_id uuid REFERENCES verification_attempts(appeal_id) ON DELETE SET NULL,
 action text NOT NULL CHECK (action IN ('list','approved','retry_required')),
 accessed_at timestamptz NOT NULL
);
REVOKE ALL ON verification_access FROM PUBLIC;

-- Keep the same materialized three-check gate for Home, the candidate query,
-- the restricted wait queue, release and dispatch. A changed photo set or a
-- suspension invalidates both active photo evidence and outstanding work.
CREATE FUNCTION invalidate_photo_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 target uuid;
BEGIN
 IF TG_TABLE_NAME='members' THEN
   target := NEW.id;
 ELSE
   IF TG_OP='UPDATE' AND OLD.member_id<>NEW.member_id THEN
     RAISE EXCEPTION 'Photo owner cannot change';
   END IF;
   target := CASE WHEN TG_OP='DELETE' THEN OLD.member_id ELSE NEW.member_id END;
   UPDATE members SET verification_media_version=verification_media_version+1 WHERE id=target;
 END IF;
 UPDATE verification_attempts
   SET superseded_at=coalesce((SELECT instant FROM local_clock),clock_timestamp())
   WHERE member_id=target AND superseded_at IS NULL;
 DELETE FROM verification_checks WHERE member_id=target AND kind='photo';
 RETURN NULL;
END $$;
CREATE TRIGGER invalidate_photo_evidence_on_change
 AFTER INSERT OR DELETE OR UPDATE OF member_id,id,fixture ON member_photos
 FOR EACH ROW EXECUTE FUNCTION invalidate_photo_evidence();
CREATE TRIGGER invalidate_photo_evidence_on_suspension
 AFTER UPDATE OF suspended ON members FOR EACH ROW WHEN (NEW.suspended AND NOT OLD.suspended)
 EXECUTE FUNCTION invalidate_photo_evidence();
