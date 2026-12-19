-- Fictional allocations only. No provider identifiers, payloads or member keys.
CREATE TABLE cost_entries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK(kind IN ('voice','model','tool')),
  purpose text NOT NULL CHECK(purpose IN ('session','retry','development','evaluation','failure')),
  simulated_cents integer NOT NULL CHECK(simulated_cents BETWEEN 1 AND 18000),
  recorded_at timestamptz NOT NULL
);
REVOKE ALL ON cost_entries FROM PUBLIC;
