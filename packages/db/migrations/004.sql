-- A one-word reply can only be interpreted in its original question context.
ALTER TABLE turns ADD COLUMN topic text;
