CREATE TABLE session_receipts (
  id uuid primary key DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  method text NOT NULL,
  key text NOT NULL,
  fingerprint text NOT NULL,
  unique(session_id,method,key)
);
