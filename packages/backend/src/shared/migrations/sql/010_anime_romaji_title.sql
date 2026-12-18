LOCK TABLE anime, seasons IN SHARE ROW EXCLUSIVE MODE;

ALTER TABLE anime ADD COLUMN romaji_title TEXT;

ALTER TABLE season_search
  ADD COLUMN anime_romaji_title TEXT,
  DROP COLUMN search_text;

ALTER TABLE season_search ADD COLUMN search_text TEXT GENERATED ALWAYS AS (
  anime_title || ' season ' || season_number::TEXT || ' ' || COALESCE(season_title, '')
  || COALESCE(' / ' || anime_romaji_title || ' season ' || season_number::TEXT, '')
) STORED;

CREATE INDEX season_search_text_idx ON season_search USING GIN (search_text gin_trgm_ops);

CREATE OR REPLACE FUNCTION sync_season_search() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  current_anime_title TEXT;
  current_romaji_title TEXT;
BEGIN
  -- Read both titles under the same lock as concurrent anime title edits.
  SELECT title, romaji_title INTO STRICT current_anime_title, current_romaji_title
  FROM anime WHERE id = NEW.anime_id FOR SHARE;

  INSERT INTO season_search (
    season_id, anime_id, anime_title, anime_romaji_title, season_number, season_title
  )
  VALUES (
    NEW.id, NEW.anime_id, current_anime_title, current_romaji_title, NEW.season_number, NEW.display_title
  )
  ON CONFLICT (season_id) DO UPDATE SET
    anime_id = EXCLUDED.anime_id,
    anime_title = EXCLUDED.anime_title,
    anime_romaji_title = EXCLUDED.anime_romaji_title,
    season_number = EXCLUDED.season_number,
    season_title = EXCLUDED.season_title;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION sync_season_search_anime_title() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  UPDATE season_search
  SET anime_title = NEW.title, anime_romaji_title = NEW.romaji_title
  WHERE anime_id = NEW.id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER season_search_sync_anime_title
AFTER UPDATE OF title, romaji_title ON anime
FOR EACH ROW WHEN (
  OLD.title IS DISTINCT FROM NEW.title OR OLD.romaji_title IS DISTINCT FROM NEW.romaji_title
)
EXECUTE FUNCTION sync_season_search_anime_title();
