ALTER TABLE episodes
  ADD COLUMN audio_language TEXT CHECK (audio_language IN ('JPY', 'eng'));
