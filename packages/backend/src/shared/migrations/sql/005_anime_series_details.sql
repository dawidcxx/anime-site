ALTER TABLE anime
  ADD COLUMN description TEXT,
  ADD COLUMN banner_media_id UUID REFERENCES media_files(id);
