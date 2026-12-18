CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Keep the backfill and trigger installation atomic with respect to catalog writes.
LOCK TABLE anime, seasons IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE season_search (
  season_id UUID PRIMARY KEY REFERENCES seasons(id) ON DELETE CASCADE,
  anime_id UUID NOT NULL,
  anime_title TEXT NOT NULL,
  season_number INTEGER NOT NULL,
  season_title TEXT,
  search_text TEXT GENERATED ALWAYS AS (
    anime_title || ' season ' || season_number::TEXT || ' ' || COALESCE(season_title, '')
  ) STORED
);

INSERT INTO season_search (season_id, anime_id, anime_title, season_number, season_title)
SELECT seasons.id, anime.id, anime.title, seasons.season_number, seasons.display_title
FROM seasons JOIN anime ON anime.id = seasons.anime_id;

CREATE INDEX season_search_text_idx ON season_search USING GIN (search_text gin_trgm_ops);
CREATE INDEX season_search_anime_idx ON season_search (anime_id);

CREATE FUNCTION sync_season_search() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  current_anime_title TEXT;
BEGIN
  -- Serialize with title changes so a concurrent season insert sees the new title.
  SELECT title INTO STRICT current_anime_title FROM anime WHERE id = NEW.anime_id FOR SHARE;

  INSERT INTO season_search (season_id, anime_id, anime_title, season_number, season_title)
  VALUES (NEW.id, NEW.anime_id, current_anime_title, NEW.season_number, NEW.display_title)
  ON CONFLICT (season_id) DO UPDATE SET
    anime_id = EXCLUDED.anime_id,
    anime_title = EXCLUDED.anime_title,
    season_number = EXCLUDED.season_number,
    season_title = EXCLUDED.season_title;

  RETURN NEW;
END;
$$;

CREATE TRIGGER season_search_sync
AFTER INSERT OR UPDATE OF anime_id, season_number, display_title ON seasons
FOR EACH ROW EXECUTE FUNCTION sync_season_search();

CREATE FUNCTION sync_season_search_anime_title() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  UPDATE season_search SET anime_title = NEW.title WHERE anime_id = NEW.id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER season_search_sync_anime_title
AFTER UPDATE OF title ON anime
FOR EACH ROW WHEN (OLD.title IS DISTINCT FROM NEW.title)
EXECUTE FUNCTION sync_season_search_anime_title();
