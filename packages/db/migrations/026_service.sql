-- Simulated acquisition and staff time only. No campaign, participant,
-- compensation or provider data. Idempotency lives in command_receipts.
CREATE TABLE service_expenses (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recorded_by uuid NOT NULL REFERENCES members,
  recorded_at timestamptz NOT NULL,
  acquisition_cents integer NOT NULL CHECK (acquisition_cents BETWEEN 0 AND 25000),
  labor_minutes integer NOT NULL CHECK (labor_minutes BETWEEN 0 AND 1440),
  CHECK (acquisition_cents + labor_minutes > 0)
);
REVOKE ALL ON service_expenses FROM PUBLIC;
