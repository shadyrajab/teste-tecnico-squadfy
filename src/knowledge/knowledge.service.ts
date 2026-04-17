import { Injectable, Inject } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { and, eq, sql } from 'drizzle-orm';
import { DRIZZLE } from '../database/database.module';
import * as schema from '../database/schema';
import { knowledgeEntries } from '../database/schema';
import { CreateKnowledgeEntryDto } from './dto/create-knowledge-entry.dto';

@Injectable()
export class KnowledgeService {
  constructor(
    @Inject(DRIZZLE) private db: NodePgDatabase<typeof schema>,
  ) {}

  async create(orgId: string, dto: CreateKnowledgeEntryDto) {
    const [entry] = await this.db
      .insert(knowledgeEntries)
      .values({
        organizationId: orgId,
        title: dto.title,
        content: dto.content,
        isRestricted: dto.isRestricted ?? false,
      })
      .returning();
    return entry;
  }

  async listByOrg(orgId: string) {
    return this.db
      .select()
      .from(knowledgeEntries)
      .where(eq(knowledgeEntries.organizationId, orgId));
  }

  async searchByOrg(orgId: string, question: string) {
    if (!question.trim()) return [];
    return this.db
      .select()
      .from(knowledgeEntries)
      .where(
        and(
          eq(knowledgeEntries.organizationId, orgId),
          sql`${knowledgeEntries.searchVector} @@ plainto_tsquery('portuguese', ${question})`,
        ),
      );
  }
}
