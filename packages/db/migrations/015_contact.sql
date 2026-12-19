-- Each message belongs to exactly the two card holders for this connection.
-- The outbox contains only an opaque message reference, never its content.
CREATE TABLE messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 sequence_no bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 proposal_id uuid NOT NULL,
 connection_id uuid NOT NULL,
 sender_id uuid NOT NULL,
 recipient_id uuid NOT NULL,
 body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 1000 AND btrim(body) <> ''),
 sent_at timestamptz NOT NULL,
 delivered_at timestamptz,
 suppressed_at timestamptz,
 alert boolean NOT NULL DEFAULT false,
 CHECK(sender_id <> recipient_id),
 CHECK(delivered_at IS NULL OR suppressed_at IS NULL),
 CHECK(suppressed_at IS NULL OR NOT alert),
 FOREIGN KEY (proposal_id,connection_id) REFERENCES connections(proposal_id,id) ON DELETE CASCADE,
 FOREIGN KEY (proposal_id,sender_id) REFERENCES proposal_cards(proposal_id,member_id) ON DELETE CASCADE,
 FOREIGN KEY (proposal_id,recipient_id) REFERENCES proposal_cards(proposal_id,member_id) ON DELETE CASCADE
);
CREATE INDEX message_thread ON messages(connection_id,sequence_no);
CREATE INDEX message_alerts ON messages(recipient_id) WHERE alert;
REVOKE ALL ON messages FROM PUBLIC;
