ALTER TABLE anime
  ADD COLUMN language TEXT NOT NULL DEFAULT 'JPY'
  CHECK (language IN ('JPY', 'eng'));
