-- Only the synthetic time source is needed to enforce grants and shift
-- boundaries inside the restricted responder views. No staff table access.
GRANT SELECT(instant) ON local_clock TO shero_safety_reader;
