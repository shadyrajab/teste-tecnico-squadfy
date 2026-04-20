import { Pool } from 'pg';

export async function runMigrations(pool: Pool): Promise<void> {
  await pool.query('CREATE EXTENSION IF NOT EXISTS vector');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS organizations (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      name       text NOT NULL,
      api_key    text NOT NULL,
      created_at timestamptz DEFAULT now() NOT NULL,
      CONSTRAINT organizations_api_key_unique UNIQUE (api_key)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS knowledge_entries (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      organization_id uuid NOT NULL REFERENCES organizations(id),
      title           text NOT NULL,
      content         text NOT NULL,
      is_restricted   boolean DEFAULT false NOT NULL,
      search_vector   tsvector,
      embedding       vector(1536),
      created_at      timestamptz DEFAULT now() NOT NULL
    )
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS knowledge_entries_search_vector_idx
      ON knowledge_entries USING gin (search_vector)
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS knowledge_entries_embedding_idx
      ON knowledge_entries USING hnsw (embedding vector_cosine_ops)
  `);

  await pool.query(`
    CREATE OR REPLACE FUNCTION knowledge_entries_search_vector_update()
    RETURNS trigger AS $$
    BEGIN
      NEW.search_vector := to_tsvector('portuguese', NEW.title || ' ' || NEW.content);
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql
  `);

  await pool.query(`
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'knowledge_entries_search_vector_trigger'
      ) THEN
        CREATE TRIGGER knowledge_entries_search_vector_trigger
          BEFORE INSERT OR UPDATE ON knowledge_entries
          FOR EACH ROW EXECUTE FUNCTION knowledge_entries_search_vector_update();
      END IF;
    END $$
  `);
}
