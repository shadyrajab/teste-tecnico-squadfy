import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  customType,
  index,
} from 'drizzle-orm/pg-core';

const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  apiKey: text('api_key').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const knowledgeEntries = pgTable(
  'knowledge_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id),
    title: text('title').notNull(),
    content: text('content').notNull(),
    isRestricted: boolean('is_restricted').notNull().default(false),
    searchVector: tsvector('search_vector'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('knowledge_entries_search_vector_idx').using('gin', table.searchVector)],
);

export type Organization = typeof organizations.$inferSelect;
export type KnowledgeEntry = typeof knowledgeEntries.$inferSelect;
