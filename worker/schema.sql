-- Apply with: npx wrangler d1 execute <database-name> --remote --file=worker/schema.sql
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY NOT NULL,
  article_id TEXT NOT NULL,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  created_at TEXT NOT NULL,
  moderated_at TEXT,
  ip_hash TEXT
);
CREATE INDEX IF NOT EXISTS idx_comments_article_status_created
  ON comments (article_id, status, created_at DESC);
