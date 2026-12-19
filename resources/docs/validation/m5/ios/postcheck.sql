-- Run immediately after the guided iOS scenario, before any reset or new login.
-- Exactly one result required. A missing fixture or wrong test slot yields no rows.
BEGIN READ ONLY;
WITH actor AS (
  SELECT id, deleted_at, suspended FROM members
  WHERE current_database() = 'shero_test_ios'
    AND EXISTS (SELECT 1 FROM public.test_marker WHERE label = 'shero-synthetic-only-v1')
    AND actor = 'A' AND role = 'member' AND id = '00000000-0000-4000-8000-000000000001'
), receipt AS (
  SELECT * FROM deletion_receipts WHERE member_id IN (SELECT id FROM actor)
)
SELECT json_build_object(
  'suspended_tombstones', (SELECT count(*) FROM actor WHERE suspended AND deleted_at IS NOT NULL),
  'retained_scam_reports', (SELECT count(*) FROM safety_reports WHERE reporter_id=a.id AND category='scam'),
  'reconciled_receipts', (SELECT count(*) FROM receipt WHERE reconciled_at IS NOT NULL AND attempts>0 AND last_code IS NULL),
  'reconciliation_events', (SELECT count(*) FROM outbox WHERE event_type='deletion.reconciled' AND aggregate_id IN (SELECT id FROM receipt)),
  'acknowledged_processors', (SELECT count(DISTINCT processor) FROM processor_deletions WHERE receipt_id IN (SELECT id FROM receipt) AND acknowledged_at IS NOT NULL),
  'remaining_simulated_handles', (SELECT count(*) FROM simulated_processor_handles WHERE member_id=a.id),
  'profiles', (SELECT count(*) FROM profiles WHERE member_id=a.id),
  'member_sessions', (SELECT count(*) FROM sessions WHERE member_id=a.id),
  'permissions', (SELECT count(*) FROM permissions WHERE member_id=a.id),
  'interviews', (SELECT count(*) FROM interviews WHERE member_id=a.id),
  'turns', (SELECT count(*) FROM turns WHERE member_id=a.id),
  'facts', (SELECT count(*) FROM facts WHERE member_id=a.id),
  'report_runs', (SELECT count(*) FROM report_runs WHERE member_id=a.id),
  'report_sections', (SELECT count(*) FROM report_sections WHERE member_id=a.id)
) FROM actor a;
COMMIT;
