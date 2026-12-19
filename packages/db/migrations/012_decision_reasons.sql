-- A reason is optional even for a pass. No other choice accepts a reason.
ALTER TABLE decisions
  DROP CONSTRAINT decisions_check,
  ADD CONSTRAINT decisions_private_reason CHECK (
    reason IS NULL OR (choice='pass' AND reason IN ('fit','timing','other'))
  );
