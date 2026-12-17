CREATE TABLE IF NOT EXISTS snatch_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  release_id INTEGER NOT NULL CHECK (release_id > 0),
  release_title TEXT NOT NULL,
  info_hash TEXT NOT NULL CHECK (length(info_hash) = 40),
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  target JSONB NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'downloading', 'processing', 'publishing', 'published', 'failed', 'cancelled')),
  downloaded_bytes BIGINT NOT NULL DEFAULT 0 CHECK (downloaded_bytes >= 0),
  error TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS snatch_jobs_updated_idx
  ON snatch_jobs (updated_at DESC);

CREATE TABLE IF NOT EXISTS snatch_job_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES snatch_jobs(id) ON DELETE CASCADE,
  file_index INTEGER NOT NULL CHECK (file_index >= 0),
  relative_path TEXT NOT NULL,
  season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  episode_number INTEGER NOT NULL CHECK (episode_number > 0),
  status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'published', 'failed')),
  episode_id UUID REFERENCES episodes(id) ON DELETE SET NULL,
  error TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS snatch_assignments_job_file_idx
  ON snatch_job_assignments (job_id, file_index);

CREATE UNIQUE INDEX IF NOT EXISTS snatch_assignments_job_destination_idx
  ON snatch_job_assignments (job_id, season_id, episode_number);

CREATE TABLE IF NOT EXISTS snatch_reservations (
  job_id UUID NOT NULL REFERENCES snatch_jobs(id) ON DELETE CASCADE,
  season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  episode_number INTEGER NOT NULL CHECK (episode_number > 0),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  PRIMARY KEY (season_id, episode_number)
);
