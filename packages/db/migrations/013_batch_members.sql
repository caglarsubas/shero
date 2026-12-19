-- Slot occupancy ends on close. The batch's disjointness constraint lasts
-- for its entire lifetime, including withdrawals and partner deletions.
CREATE TABLE batch_members (
 batch_id uuid NOT NULL REFERENCES review_batches ON DELETE CASCADE,
 member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 PRIMARY KEY(batch_id,member_id)
);
INSERT INTO batch_members(batch_id,member_id)
 SELECT batch_id,a FROM proposals UNION SELECT batch_id,b FROM proposals;
REVOKE ALL ON batch_members FROM PUBLIC;
