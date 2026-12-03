CREATE TABLE IF NOT EXISTS processing_stages (
  lecture_id TEXT NOT NULL REFERENCES lectures(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  stage TEXT NOT NULL CHECK(stage IN ('rag','speakers','concepts')),
  revision TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('running','completed','failed')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(lecture_id,stage)
);
ALTER TABLE processing_stages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON processing_stages FROM PUBLIC, anon, authenticated;
CREATE UNIQUE INDEX IF NOT EXISTS transcripts_lecture_owner_key ON transcripts(lecture_id,user_id);
CREATE UNIQUE INDEX IF NOT EXISTS lecture_notes_lecture_owner_key ON lecture_notes(lecture_id,user_id);
CREATE INDEX IF NOT EXISTS lectures_owner_id_idx ON lectures(user_id,id);
CREATE INDEX IF NOT EXISTS lecture_notes_owner_id_idx ON lecture_notes(user_id,id);
ALTER TABLE lectures ADD CONSTRAINT lectures_status_valid CHECK(status IN ('uploaded','processing','completed','failed'));
ALTER TABLE transcripts ADD CONSTRAINT transcripts_status_valid CHECK(status IN ('processing','completed','failed') OR status LIKE 'transcribing%');
ALTER TABLE lecture_notes ADD CONSTRAINT lecture_notes_status_valid CHECK(status IN ('idle','generating','completed','failed'));
