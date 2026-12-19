-- Synthetic ledger only. Keep usage independent of account deletion.
-- The one interview-level counter is erased with the interview.
ALTER TABLE interviews ADD COLUMN provider_cents integer NOT NULL DEFAULT 0
  CHECK (provider_cents BETWEEN 0 AND 50);
ALTER TABLE interviews ADD COLUMN capture_prepaid boolean NOT NULL DEFAULT false;

CREATE TABLE cost_holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket text NOT NULL CHECK (bucket IN ('development','renewal','qa','pending')),
  kind text NOT NULL CHECK (kind IN ('voice','model','tool')),
  reserved_cents integer NOT NULL CHECK (reserved_cents BETWEEN 1 AND 18000),
  reserved_at timestamptz NOT NULL,
  closed_at timestamptz
);
-- Closed with no entry means released in full. Only the converted amount
-- becomes an accrual. Old rows retain their original dates and amounts.
ALTER TABLE cost_entries ADD COLUMN hold_id uuid UNIQUE REFERENCES cost_holds;
CREATE TABLE cost_alerts (
  threshold integer PRIMARY KEY CHECK (threshold IN (9000,13500,16200)),
  crossed_at timestamptz NOT NULL
);
CREATE TABLE cost_authorizations (
  ceiling integer PRIMARY KEY CHECK (ceiling BETWEEN 16201 AND 18000),
  reason text NOT NULL CHECK (reason IN ('evaluation','recovery')),
  approved_at timestamptz NOT NULL
);
REVOKE ALL ON cost_holds,cost_alerts,cost_authorizations FROM PUBLIC;

-- Backfill the first recorded crossing without inventing an owner waiver.
INSERT INTO cost_alerts(threshold,crossed_at)
SELECT amount,min(recorded_at)
FROM (SELECT recorded_at,sum(simulated_cents) OVER (ORDER BY recorded_at,id) running
      FROM cost_entries) totals
CROSS JOIN (VALUES(9000),(13500),(16200)) marks(amount)
WHERE running >= amount GROUP BY amount;
