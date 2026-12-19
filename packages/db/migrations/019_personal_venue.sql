-- An approved personal setting belongs to its owner. Erasing the other
-- account removes the conversation and its source sentence, but must not
-- withdraw the surviving member's explicit planning choice.
ALTER TABLE venue_preferences
 DROP CONSTRAINT venue_preferences_check,
 DROP CONSTRAINT venue_preferences_source_id_member_id_fkey,
 ADD CHECK (quiet IS NOT NULL OR source_id IS NULL),
 ADD FOREIGN KEY (source_id,member_id)
 REFERENCES outcomes(connection_id,member_id) ON DELETE SET NULL (source_id);
