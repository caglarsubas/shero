-- An optional exclusive deadline belongs to one use of one fact. Retain
-- the decision in the consent history independently of the latest grant.
ALTER TABLE permissions ADD COLUMN valid_until timestamptz,
  ADD CONSTRAINT permission_deadline CHECK (valid_until IS NULL OR
    (purpose IN ('matching','sharing') AND subject<>'' AND allowed AND valid_until>decided_at));
ALTER TABLE consent_events ADD COLUMN valid_until timestamptz,
  ADD CONSTRAINT consent_deadline CHECK (valid_until IS NULL OR
    (purpose IN ('matching','sharing') AND subject<>'' AND allowed AND valid_until>decided_at));

-- Preserve 029's restricted projection. An expired firm requirement must
-- remove the member from staff waits even if cleanup has not run.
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
