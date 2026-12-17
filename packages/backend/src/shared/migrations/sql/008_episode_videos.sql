CREATE TABLE episode_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  episode_id uuid NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  media_file_id uuid NOT NULL REFERENCES media_files(id),
  audio_language text,
  label text,
  created_at timestamp NOT NULL DEFAULT now(),
  UNIQUE (episode_id, media_file_id)
);

CREATE INDEX episode_videos_media_file_idx ON episode_videos (media_file_id);

INSERT INTO episode_videos (episode_id, media_file_id, audio_language, created_at)
SELECT episodes.id, episodes.video_media_id, episodes.audio_language, media_files.created_at
FROM episodes JOIN media_files ON media_files.id = episodes.video_media_id;

ALTER TABLE episodes ALTER COLUMN video_media_id DROP NOT NULL;

CREATE TABLE encode_video_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  episode_id uuid NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  input_video_id uuid NOT NULL,
  output_video_id uuid REFERENCES episode_videos(id) ON DELETE SET NULL,
  preset text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  error text,
  created_at timestamp NOT NULL DEFAULT now(),
  UNIQUE (input_video_id, preset)
);

CREATE INDEX encode_video_jobs_queue_idx ON encode_video_jobs (created_at, id)
WHERE status = 'queued';

CREATE TABLE pending_video_file_removals (
  storage_key text PRIMARY KEY
);
