import { Injectable, Inject } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { DRIZZLE } from '../database/database.module';
import * as schema from '../database/schema';
import { organizations } from '../database/schema';

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(DRIZZLE) private db: NodePgDatabase<typeof schema>,
  ) {}

  async create(name: string, apiKey: string) {
    const [org] = await this.db
      .insert(organizations)
      .values({ name, apiKey })
      .returning();
    return org;
  }

  async findByApiKey(apiKey: string) {
    const [org] = await this.db
      .select()
      .from(organizations)
      .where(eq(organizations.apiKey, apiKey));
    return org ?? null;
  }

  async findById(id: string) {
    const [org] = await this.db
      .select()
      .from(organizations)
      .where(eq(organizations.id, id));
    return org ?? null;
  }
}
