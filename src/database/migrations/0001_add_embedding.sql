ALTER TABLE knowledge_entries ADD COLUMN IF NOT EXISTS embedding vector(1536);

CREATE INDEX IF NOT EXISTS knowledge_entries_embedding_idx
  ON knowledge_entries USING hnsw (embedding vector_cosine_ops);
