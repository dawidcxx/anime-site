ALTER TABLE snatch_jobs
  ADD COLUMN claim_token UUID,
  ADD COLUMN next_poll_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX snatch_jobs_poll_idx
  ON snatch_jobs (next_poll_at, created_at, id)
  WHERE status IN ('queued', 'downloading', 'processing', 'publishing');
