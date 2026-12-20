-- Private matching checks belong to the viewer. Wording references belong
-- to the subject of the card. Never persist the text or an interview here.
CREATE TABLE proposal_fact_refs (
  card_id uuid NOT NULL REFERENCES proposal_cards ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('matching','sharing')),
  fact_id uuid NOT NULL REFERENCES facts ON DELETE CASCADE,
  revision integer NOT NULL,
  grant_id uuid NOT NULL REFERENCES permissions ON DELETE CASCADE,
  wording_digest text,
  CHECK ((purpose='sharing')=(wording_digest IS NOT NULL)),
  PRIMARY KEY(card_id,purpose,fact_id)
);
CREATE INDEX proposal_refs_by_fact ON proposal_fact_refs(fact_id);
CREATE INDEX proposal_refs_by_grant ON proposal_fact_refs(grant_id);
REVOKE ALL ON proposal_fact_refs FROM PUBLIC;
