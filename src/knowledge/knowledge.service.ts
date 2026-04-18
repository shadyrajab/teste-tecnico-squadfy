import { Injectable, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { and, eq, sql } from 'drizzle-orm';
import { OpenAIEmbeddings } from '@langchain/openai';
import { DRIZZLE } from '../database/database.module';
import * as schema from '../database/schema';
import { knowledgeEntries, KnowledgeEntry } from '../database/schema';
import { CreateKnowledgeEntryDto } from './dto/create-knowledge-entry.dto';

@Injectable()
export class KnowledgeService {
  private readonly embeddings: OpenAIEmbeddings;

  constructor(
    @Inject(DRIZZLE) private db: NodePgDatabase<typeof schema>,
    private readonly configService: ConfigService,
  ) {
    this.embeddings = new OpenAIEmbeddings({
      model: 'text-embedding-3-small',
      apiKey: this.configService.get<string>('OPENAI_API_KEY'),
    });
  }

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

    const embedding = await this.generateEmbedding(`${dto.title} ${dto.content}`);
    await this.db
      .update(knowledgeEntries)
      .set({ embedding })
      .where(eq(knowledgeEntries.id, entry.id));

    return entry;
  }

  async listByOrg(orgId: string) {
    return this.db
      .select()
      .from(knowledgeEntries)
      .where(eq(knowledgeEntries.organizationId, orgId));
  }

  async searchByOrg(orgId: string, question: string): Promise<KnowledgeEntry[]> {
    if (!question.trim()) return [];

    const [ftsResults, queryEmbedding] = await Promise.all([
      this.ftsSearch(orgId, question),
      this.generateEmbedding(question),
    ]);

    const vecResults = await this.vectorSearch(orgId, queryEmbedding);

    return this.rrfFusion(ftsResults, vecResults);
  }

  private async ftsSearch(orgId: string, question: string): Promise<KnowledgeEntry[]> {
    const tsQuery = sql`to_tsquery('portuguese', regexp_replace(
      plainto_tsquery('portuguese', ${question})::text, ' & ', ' | ', 'g'
    ))`;
    return this.db
      .select()
      .from(knowledgeEntries)
      .where(
        and(
          eq(knowledgeEntries.organizationId, orgId),
          sql`${knowledgeEntries.searchVector} @@ ${tsQuery}`,
        ),
      )
      .orderBy(sql`ts_rank(${knowledgeEntries.searchVector}, ${tsQuery}) DESC`)
      .limit(10);
  }

  private async vectorSearch(orgId: string, embedding: number[]): Promise<KnowledgeEntry[]> {
    const embeddingStr = `[${embedding.join(',')}]`;
    return this.db
      .select()
      .from(knowledgeEntries)
      .where(
        and(
          eq(knowledgeEntries.organizationId, orgId),
          sql`${knowledgeEntries.embedding} IS NOT NULL`,
        ),
      )
      .orderBy(sql`${knowledgeEntries.embedding} <=> ${embeddingStr}::vector`)
      .limit(10);
  }

  private rrfFusion(fts: KnowledgeEntry[], vec: KnowledgeEntry[], k = 60): KnowledgeEntry[] {
    const scores = new Map<string, number>();

    fts.forEach((entry, idx) => {
      scores.set(entry.id, (scores.get(entry.id) ?? 0) + 1 / (k + idx + 1));
    });
    vec.forEach((entry, idx) => {
      scores.set(entry.id, (scores.get(entry.id) ?? 0) + 1 / (k + idx + 1));
    });

    const allEntries = new Map<string, KnowledgeEntry>();
    [...fts, ...vec].forEach((e) => allEntries.set(e.id, e));

    return [...allEntries.values()]
      .sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0))
      .slice(0, 5);
  }

  private async generateEmbedding(text: string): Promise<number[]> {
    return this.embeddings.embedQuery(text);
  }
}
