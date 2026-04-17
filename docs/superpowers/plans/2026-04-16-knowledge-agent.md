# Knowledge Agent API — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a NestJS API with a LangGraph agent that answers organizational knowledge queries, enforcing per-org isolation and three response types: answered, restricted, insufficient.

**Architecture:** Conditional-edge LangGraph graph com 5 nós (retrieve → router → generate_answer | restricted_response | insufficient_response). Retrieval via PostgreSQL full-text search filtrado por `organization_id`. Auth via `X-API-Key` header resolvido para `orgId` pelo `ApiKeyGuard`.

**Tech Stack:** NestJS 11, TypeScript strict, Drizzle ORM, PostgreSQL 16, @langchain/langgraph, @langchain/openai, @langchain/core, Jest, Bruno

---

## File Map

| arquivo | responsabilidade |
|---|---|
| `docker-compose.yml` | PostgreSQL 16 local |
| `.env` / `.env.example` | variáveis de ambiente |
| `drizzle.config.ts` | config do Drizzle Kit |
| `src/database/schema.ts` | tabelas Drizzle |
| `src/database/database.module.ts` | provider DRIZZLE |
| `src/database/seed.ts` | 2 orgs + 8 knowledge entries |
| `src/organizations/organizations.service.ts` | create, findByApiKey, findById |
| `src/organizations/organizations.controller.ts` | POST /organizations |
| `src/organizations/organizations.module.ts` | módulo + export do service |
| `src/organizations/dto/create-organization.dto.ts` | DTO |
| `src/knowledge/knowledge.service.ts` | create, listByOrg, searchByOrg |
| `src/knowledge/knowledge.controller.ts` | POST + GET /organizations/:id/knowledge |
| `src/knowledge/knowledge.module.ts` | módulo + export do service |
| `src/knowledge/dto/create-knowledge-entry.dto.ts` | DTO |
| `src/common/guards/api-key.guard.ts` | resolve X-API-Key → orgId no request |
| `src/common/guards/api-key.guard.spec.ts` | testes do guard |
| `src/agent/graph/graph.state.ts` | GraphAnnotation + GraphState type |
| `src/agent/graph/nodes/router.node.ts` | routing determinístico (sem LLM) |
| `src/agent/graph/nodes/router.node.spec.ts` | testes do router |
| `src/agent/graph/nodes/retrieve.node.ts` | factory: busca full-text por orgId |
| `src/agent/graph/nodes/retrieve.node.spec.ts` | testes do retrieve |
| `src/agent/graph/nodes/restricted-response.node.ts` | resposta fixa — conteúdo restrito |
| `src/agent/graph/nodes/insufficient-response.node.ts` | resposta fixa — conhecimento insuficiente |
| `src/agent/graph/nodes/generate-answer.node.ts` | factory: GPT-4o com contexto limitado |
| `src/agent/graph/nodes/generate-answer.node.spec.ts` | testes do generate-answer |
| `src/agent/graph/graph.builder.ts` | monta e compila o StateGraph |
| `src/agent/agent.service.ts` | invoca o grafo |
| `src/agent/agent.controller.ts` | POST /agent/query |
| `src/agent/agent.module.ts` | módulo |
| `src/agent/dto/query-agent.dto.ts` | DTO |
| `src/app.module.ts` | módulo raiz |
| `bruno/bruno.json` | metadados da coleção Bruno |
| `bruno/environments/local.bru` | variáveis locais (baseUrl, api keys) |
| `bruno/organizations/create-organization.bru` | POST /organizations |
| `bruno/knowledge/add-knowledge-entry.bru` | POST /organizations/:id/knowledge |
| `bruno/knowledge/list-knowledge-entries.bru` | GET /organizations/:id/knowledge |
| `bruno/agent/query-answered.bru` | POST /agent/query — caso respondido |
| `bruno/agent/query-restricted.bru` | POST /agent/query — caso restrito |
| `bruno/agent/query-insufficient.bru` | POST /agent/query — caso insuficiente |

---

## Task 1: Foundation — deps, tsconfig, docker, env

**Files:**
- Modify: `tsconfig.json`
- Create: `docker-compose.yml`
- Create: `.env`
- Create: `.env.example`
- Create: `drizzle.config.ts`

- [ ] **Step 1: Instalar dependências**

```bash
npm install drizzle-orm pg @nestjs/config @langchain/langgraph @langchain/openai @langchain/core
npm install -D drizzle-kit @types/pg
```

Saída esperada: `added N packages` sem erros.

- [ ] **Step 2: Habilitar TypeScript strict**

Substituir o conteúdo de `tsconfig.json`:

```json
{
  "compilerOptions": {
    "module": "commonjs",
    "declaration": true,
    "removeComments": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "allowSyntheticDefaultImports": true,
    "target": "ES2023",
    "sourceMap": true,
    "outDir": "./dist",
    "baseUrl": "./",
    "incremental": true,
    "skipLibCheck": true,
    "strict": true,
    "forceConsistentCasingInFileNames": true,
    "noFallthroughCasesInSwitch": false
  }
}
```

- [ ] **Step 3: Criar docker-compose.yml**

```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: squadfy
      POSTGRES_USER: squadfy
      POSTGRES_PASSWORD: squadfy
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

volumes:
  postgres_data:
```

- [ ] **Step 4: Criar .env.example e .env**

`.env.example`:
```
DATABASE_URL=postgresql://squadfy:squadfy@localhost:5432/squadfy
OPENAI_API_KEY=sk-...
```

`.env` (com os mesmos valores — a OpenAI key real será preenchida pelo desenvolvedor):
```
DATABASE_URL=postgresql://squadfy:squadfy@localhost:5432/squadfy
OPENAI_API_KEY=sk-...
```

- [ ] **Step 5: Criar drizzle.config.ts**

```typescript
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/database/schema.ts',
  out: './src/database/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://squadfy:squadfy@localhost:5432/squadfy',
  },
});
```

- [ ] **Step 6: Subir o Postgres**

```bash
docker compose up -d
```

Saída esperada: `Container postgres Started` (ou similar).

- [ ] **Step 7: Commit**

```bash
git add tsconfig.json docker-compose.yml .env.example drizzle.config.ts package.json package-lock.json
git commit -m "chore: add dependencies, strict tsconfig, docker-compose"
```

---

## Task 2: Database schema + Drizzle

**Files:**
- Create: `src/database/schema.ts`
- Create: `src/database/database.module.ts`
- Create: `src/database/migrations/` (gerado pelo drizzle-kit)

- [ ] **Step 1: Criar src/database/schema.ts**

```typescript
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
```

- [ ] **Step 2: Criar src/database/database.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export const DRIZZLE = 'DRIZZLE';

@Module({
  providers: [
    {
      provide: DRIZZLE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const pool = new Pool({
          connectionString: config.get<string>('DATABASE_URL'),
        });
        return drizzle(pool, { schema });
      },
    },
  ],
  exports: [DRIZZLE],
})
export class DatabaseModule {}
```

- [ ] **Step 3: Gerar migration**

```bash
npx drizzle-kit generate
```

Saída esperada: arquivo criado em `src/database/migrations/0000_*.sql`.

- [ ] **Step 4: Adicionar trigger de search_vector à migration**

Abrir o arquivo `src/database/migrations/0000_*.sql` e **append** ao final:

```sql
-- Trigger para manter search_vector atualizado
CREATE OR REPLACE FUNCTION knowledge_entries_search_vector_update()
RETURNS trigger AS $$
BEGIN
  NEW.search_vector := to_tsvector('portuguese', NEW.title || ' ' || NEW.content);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER knowledge_entries_search_vector_trigger
  BEFORE INSERT OR UPDATE ON knowledge_entries
  FOR EACH ROW EXECUTE FUNCTION knowledge_entries_search_vector_update();
```

- [ ] **Step 5: Adicionar scripts ao package.json**

No objeto `"scripts"` do `package.json`, adicionar:

```json
"db:generate": "drizzle-kit generate",
"db:migrate": "drizzle-kit migrate",
"db:seed": "ts-node -r tsconfig-paths/register src/database/seed.ts",
"db:studio": "drizzle-kit studio"
```

- [ ] **Step 6: Atualizar src/app.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
  ],
})
export class AppModule {}
```

- [ ] **Step 7: Aplicar migration**

```bash
npm run db:migrate
```

Saída esperada: `Applying migration 0000_*` sem erros.

- [ ] **Step 8: Commit**

```bash
git add src/database/ drizzle.config.ts package.json
git commit -m "feat: database schema, drizzle setup, search_vector trigger"
```

---

## Task 3: Organizations module

**Files:**
- Create: `src/organizations/dto/create-organization.dto.ts`
- Create: `src/organizations/organizations.service.ts`
- Create: `src/organizations/organizations.controller.ts`
- Create: `src/organizations/organizations.module.ts`
- Modify: `src/app.module.ts`

- [ ] **Step 1: Criar DTO**

`src/organizations/dto/create-organization.dto.ts`:
```typescript
export class CreateOrganizationDto {
  name!: string;
}
```

- [ ] **Step 2: Criar organizations.service.ts**

```typescript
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
```

- [ ] **Step 3: Criar organizations.controller.ts**

```typescript
import { Controller, Post, Body } from '@nestjs/common';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { randomUUID } from 'crypto';

@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post()
  create(@Body() dto: CreateOrganizationDto) {
    const apiKey = `org_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
    return this.organizationsService.create(dto.name, apiKey);
  }
}
```

- [ ] **Step 4: Criar organizations.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';

@Module({
  imports: [DatabaseModule],
  controllers: [OrganizationsController],
  providers: [OrganizationsService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
```

- [ ] **Step 5: Registrar no app.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { OrganizationsModule } from './organizations/organizations.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    OrganizationsModule,
  ],
})
export class AppModule {}
```

- [ ] **Step 6: Commit**

```bash
git add src/organizations/ src/app.module.ts
git commit -m "feat: organizations module (create, findByApiKey)"
```

---

## Task 4: Knowledge module

**Files:**
- Create: `src/knowledge/dto/create-knowledge-entry.dto.ts`
- Create: `src/knowledge/knowledge.service.ts`
- Create: `src/knowledge/knowledge.controller.ts`
- Create: `src/knowledge/knowledge.module.ts`
- Modify: `src/app.module.ts`

- [ ] **Step 1: Criar DTO**

`src/knowledge/dto/create-knowledge-entry.dto.ts`:
```typescript
export class CreateKnowledgeEntryDto {
  title!: string;
  content!: string;
  isRestricted?: boolean;
}
```

- [ ] **Step 2: Criar knowledge.service.ts**

```typescript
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
```

- [ ] **Step 3: Criar knowledge.controller.ts**

```typescript
import { Controller, Post, Get, Body, Param } from '@nestjs/common';
import { KnowledgeService } from './knowledge.service';
import { CreateKnowledgeEntryDto } from './dto/create-knowledge-entry.dto';

@Controller('organizations/:orgId/knowledge')
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @Post()
  create(@Param('orgId') orgId: string, @Body() dto: CreateKnowledgeEntryDto) {
    return this.knowledgeService.create(orgId, dto);
  }

  @Get()
  list(@Param('orgId') orgId: string) {
    return this.knowledgeService.listByOrg(orgId);
  }
}
```

- [ ] **Step 4: Criar knowledge.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeService } from './knowledge.service';

@Module({
  imports: [DatabaseModule],
  controllers: [KnowledgeController],
  providers: [KnowledgeService],
  exports: [KnowledgeService],
})
export class KnowledgeModule {}
```

- [ ] **Step 5: Registrar no app.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { KnowledgeModule } from './knowledge/knowledge.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    OrganizationsModule,
    KnowledgeModule,
  ],
})
export class AppModule {}
```

- [ ] **Step 6: Commit**

```bash
git add src/knowledge/ src/app.module.ts
git commit -m "feat: knowledge module (create, list, full-text search)"
```

---

## Task 5: ApiKeyGuard — TDD

**Files:**
- Create: `src/common/guards/api-key.guard.spec.ts`
- Create: `src/common/guards/api-key.guard.ts`

- [ ] **Step 1: Criar o arquivo de teste**

`src/common/guards/api-key.guard.spec.ts`:
```typescript
import { UnauthorizedException } from '@nestjs/common';
import { ExecutionContext } from '@nestjs/common';
import { ApiKeyGuard } from './api-key.guard';

const mockOrganizationsService = {
  findByApiKey: jest.fn(),
};

function makeContext(headers: Record<string, string>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers }),
    }),
  } as unknown as ExecutionContext;
}

describe('ApiKeyGuard', () => {
  let guard: ApiKeyGuard;

  beforeEach(() => {
    guard = new ApiKeyGuard(mockOrganizationsService as any);
    jest.clearAllMocks();
  });

  it('retorna true e injeta orgId quando a chave é válida', async () => {
    mockOrganizationsService.findByApiKey.mockResolvedValue({ id: 'org-1', name: 'Acme' });
    const req: Record<string, unknown> = { headers: { 'x-api-key': 'valid-key' } };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;

    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
    expect(req['orgId']).toBe('org-1');
    expect(mockOrganizationsService.findByApiKey).toHaveBeenCalledWith('valid-key');
  });

  it('lança UnauthorizedException para chave inválida', async () => {
    mockOrganizationsService.findByApiKey.mockResolvedValue(null);
    await expect(
      guard.canActivate(makeContext({ 'x-api-key': 'bad-key' })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('lança UnauthorizedException quando header não está presente', async () => {
    await expect(
      guard.canActivate(makeContext({})),
    ).rejects.toThrow(UnauthorizedException);
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

```bash
npx jest api-key.guard --no-coverage
```

Saída esperada: `FAIL` — `Cannot find module './api-key.guard'`.

- [ ] **Step 3: Criar src/common/guards/api-key.guard.ts**

```typescript
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { OrganizationsService } from '../../organizations/organizations.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly organizationsService: OrganizationsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Record<string, unknown>>();
    const apiKey = (request['headers'] as Record<string, string>)['x-api-key'];

    if (!apiKey) throw new UnauthorizedException('X-API-Key header is required');

    const org = await this.organizationsService.findByApiKey(apiKey);
    if (!org) throw new UnauthorizedException('Invalid API key');

    request['orgId'] = org.id;
    return true;
  }
}
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

```bash
npx jest api-key.guard --no-coverage
```

Saída esperada: `PASS` — 3 testes passando.

- [ ] **Step 5: Commit**

```bash
git add src/common/
git commit -m "feat: ApiKeyGuard with tests (X-API-Key → orgId)"
```

---

## Task 6: Graph state

**Files:**
- Create: `src/agent/graph/graph.state.ts`

- [ ] **Step 1: Criar graph.state.ts**

```typescript
import { Annotation } from '@langchain/langgraph';
import { KnowledgeEntry } from '../../database/schema';

export const GraphAnnotation = Annotation.Root({
  orgId: Annotation<string>(),
  question: Annotation<string>(),
  entries: Annotation<KnowledgeEntry[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),
  responseType: Annotation<'answered' | 'restricted' | 'insufficient' | undefined>({
    default: () => undefined,
  }),
  answer: Annotation<string | undefined>({
    default: () => undefined,
  }),
});

export type GraphState = typeof GraphAnnotation.State;
```

- [ ] **Step 2: Commit**

```bash
git add src/agent/graph/graph.state.ts
git commit -m "feat: LangGraph state annotation"
```

---

## Task 7: Router node — TDD

**Files:**
- Create: `src/agent/graph/nodes/router.node.spec.ts`
- Create: `src/agent/graph/nodes/router.node.ts`

- [ ] **Step 1: Criar o arquivo de teste**

`src/agent/graph/nodes/router.node.spec.ts`:
```typescript
import { routerNode, routerEdge } from './router.node';
import { KnowledgeEntry } from '../../../database/schema';

function makeEntry(overrides: Partial<KnowledgeEntry> = {}): KnowledgeEntry {
  return {
    id: 'entry-1',
    organizationId: 'org-1',
    title: 'Título',
    content: 'Conteúdo',
    isRestricted: false,
    searchVector: null,
    createdAt: new Date(),
    ...overrides,
  };
}

const baseState = {
  orgId: 'org-1',
  question: 'pergunta?',
  entries: [] as KnowledgeEntry[],
  responseType: undefined as 'answered' | 'restricted' | 'insufficient' | undefined,
  answer: undefined as string | undefined,
};

describe('routerNode', () => {
  it('retorna responseType insufficient quando entries está vazio', () => {
    const result = routerNode({ ...baseState, entries: [] });
    expect(result.responseType).toBe('insufficient');
  });

  it('retorna responseType restricted quando algum entry é restrito', () => {
    const result = routerNode({
      ...baseState,
      entries: [makeEntry({ isRestricted: true }), makeEntry({ isRestricted: false })],
    });
    expect(result.responseType).toBe('restricted');
  });

  it('retorna responseType answered quando todos os entries são não-restritos', () => {
    const result = routerNode({
      ...baseState,
      entries: [makeEntry({ isRestricted: false }), makeEntry({ id: 'entry-2', isRestricted: false })],
    });
    expect(result.responseType).toBe('answered');
  });
});

describe('routerEdge', () => {
  it('retorna generate_answer quando responseType é answered', () => {
    expect(routerEdge({ ...baseState, responseType: 'answered' })).toBe('generate_answer');
  });

  it('retorna restricted_response quando responseType é restricted', () => {
    expect(routerEdge({ ...baseState, responseType: 'restricted' })).toBe('restricted_response');
  });

  it('retorna insufficient_response quando responseType é insufficient', () => {
    expect(routerEdge({ ...baseState, responseType: 'insufficient' })).toBe('insufficient_response');
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

```bash
npx jest router.node --no-coverage
```

Saída esperada: `FAIL` — `Cannot find module './router.node'`.

- [ ] **Step 3: Criar src/agent/graph/nodes/router.node.ts**

```typescript
import { GraphState } from '../graph.state';

export function routerNode(state: GraphState): Partial<GraphState> {
  if (state.entries.length === 0) return { responseType: 'insufficient' };
  if (state.entries.some((e) => e.isRestricted)) return { responseType: 'restricted' };
  return { responseType: 'answered' };
}

export function routerEdge(state: GraphState): string {
  if (state.responseType === 'answered') return 'generate_answer';
  if (state.responseType === 'restricted') return 'restricted_response';
  return 'insufficient_response';
}
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

```bash
npx jest router.node --no-coverage
```

Saída esperada: `PASS` — 6 testes passando.

- [ ] **Step 5: Commit**

```bash
git add src/agent/graph/nodes/router.node.ts src/agent/graph/nodes/router.node.spec.ts
git commit -m "feat: router node with tests (routing logic)"
```

---

## Task 8: Retrieve node — TDD

**Files:**
- Create: `src/agent/graph/nodes/retrieve.node.spec.ts`
- Create: `src/agent/graph/nodes/retrieve.node.ts`

- [ ] **Step 1: Criar o arquivo de teste**

`src/agent/graph/nodes/retrieve.node.spec.ts`:
```typescript
import { createRetrieveNode } from './retrieve.node';
import { KnowledgeEntry } from '../../../database/schema';

function makeEntry(orgId: string): KnowledgeEntry {
  return {
    id: 'entry-1',
    organizationId: orgId,
    title: 'Título',
    content: 'Conteúdo',
    isRestricted: false,
    searchVector: null,
    createdAt: new Date(),
  };
}

const baseState = {
  orgId: 'org-a',
  question: 'política de férias',
  entries: [] as KnowledgeEntry[],
  responseType: undefined as 'answered' | 'restricted' | 'insufficient' | undefined,
  answer: undefined as string | undefined,
};

describe('createRetrieveNode', () => {
  const mockKnowledgeService = { searchByOrg: jest.fn() };

  beforeEach(() => jest.clearAllMocks());

  it('chama searchByOrg com orgId e question corretos', async () => {
    mockKnowledgeService.searchByOrg.mockResolvedValue([]);
    const node = createRetrieveNode(mockKnowledgeService as any);

    await node({ ...baseState, orgId: 'org-abc', question: 'férias?' });

    expect(mockKnowledgeService.searchByOrg).toHaveBeenCalledWith('org-abc', 'férias?');
  });

  it('retorna os entries da org correta', async () => {
    const orgAEntry = makeEntry('org-a');
    mockKnowledgeService.searchByOrg.mockResolvedValue([orgAEntry]);
    const node = createRetrieveNode(mockKnowledgeService as any);

    const result = await node({ ...baseState, orgId: 'org-a' });

    expect(result.entries).toEqual([orgAEntry]);
  });

  it('não retorna entries de outra organização', async () => {
    // searchByOrg para org-b não deve retornar entries de org-a
    mockKnowledgeService.searchByOrg.mockImplementation((orgId: string) => {
      if (orgId === 'org-b') return Promise.resolve([]);
      return Promise.resolve([makeEntry(orgId)]);
    });
    const node = createRetrieveNode(mockKnowledgeService as any);

    const result = await node({ ...baseState, orgId: 'org-b' });

    expect(result.entries).toEqual([]);
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

```bash
npx jest retrieve.node --no-coverage
```

Saída esperada: `FAIL` — `Cannot find module './retrieve.node'`.

- [ ] **Step 3: Criar src/agent/graph/nodes/retrieve.node.ts**

```typescript
import { KnowledgeService } from '../../../knowledge/knowledge.service';
import { GraphState } from '../graph.state';

export function createRetrieveNode(knowledgeService: KnowledgeService) {
  return async (state: GraphState): Promise<Partial<GraphState>> => {
    const entries = await knowledgeService.searchByOrg(state.orgId, state.question);
    return { entries };
  };
}
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

```bash
npx jest retrieve.node --no-coverage
```

Saída esperada: `PASS` — 3 testes passando.

- [ ] **Step 5: Commit**

```bash
git add src/agent/graph/nodes/retrieve.node.ts src/agent/graph/nodes/retrieve.node.spec.ts
git commit -m "feat: retrieve node with tests (org isolation)"
```

---

## Task 9: Nós de resposta fixa (sem LLM)

**Files:**
- Create: `src/agent/graph/nodes/restricted-response.node.ts`
- Create: `src/agent/graph/nodes/insufficient-response.node.ts`

- [ ] **Step 1: Criar restricted-response.node.ts**

```typescript
import { GraphState } from '../graph.state';

export function restrictedResponseNode(state: GraphState): Partial<GraphState> {
  return {
    responseType: 'restricted',
    answer:
      'Esta informação é restrita e não pode ser compartilhada. ' +
      'Entre em contato com o responsável da área para mais detalhes.',
  };
}
```

- [ ] **Step 2: Criar insufficient-response.node.ts**

```typescript
import { GraphState } from '../graph.state';

export function insufficientResponseNode(state: GraphState): Partial<GraphState> {
  return {
    responseType: 'insufficient',
    answer:
      'Não encontrei informações suficientes na base de conhecimento ' +
      'para responder esta pergunta com segurança.',
  };
}
```

- [ ] **Step 3: Commit**

```bash
git add src/agent/graph/nodes/restricted-response.node.ts src/agent/graph/nodes/insufficient-response.node.ts
git commit -m "feat: restricted and insufficient response nodes"
```

---

## Task 10: Generate answer node — TDD

**Files:**
- Create: `src/agent/graph/nodes/generate-answer.node.spec.ts`
- Create: `src/agent/graph/nodes/generate-answer.node.ts`

- [ ] **Step 1: Criar o arquivo de teste**

`src/agent/graph/nodes/generate-answer.node.spec.ts`:
```typescript
import { createGenerateAnswerNode } from './generate-answer.node';
import { KnowledgeEntry } from '../../../database/schema';

function makeEntry(overrides: Partial<KnowledgeEntry> = {}): KnowledgeEntry {
  return {
    id: 'entry-1',
    organizationId: 'org-1',
    title: 'Política de Férias',
    content: 'Colaboradores têm direito a 30 dias de férias por ano.',
    isRestricted: false,
    searchVector: null,
    createdAt: new Date(),
    ...overrides,
  };
}

const baseState = {
  orgId: 'org-1',
  question: 'Quantos dias de férias tenho?',
  entries: [makeEntry()],
  responseType: 'answered' as const,
  answer: undefined as string | undefined,
};

describe('createGenerateAnswerNode', () => {
  const mockLlm = { invoke: jest.fn() };

  beforeEach(() => jest.clearAllMocks());

  it('o prompt enviado ao LLM contém o título e conteúdo do entry', async () => {
    mockLlm.invoke.mockResolvedValue({ content: 'Você tem 30 dias.' });
    const node = createGenerateAnswerNode(mockLlm as any);

    await node(baseState);

    const [messages] = mockLlm.invoke.mock.calls[0] as [Array<{ content: string }>];
    const promptContent = messages[0].content;
    expect(promptContent).toContain('Política de Férias');
    expect(promptContent).toContain('30 dias de férias por ano');
    expect(promptContent).toContain('Quantos dias de férias tenho?');
  });

  it('retorna a resposta do LLM como answer com responseType answered', async () => {
    mockLlm.invoke.mockResolvedValue({ content: 'Você tem 30 dias de férias.' });
    const node = createGenerateAnswerNode(mockLlm as any);

    const result = await node(baseState);

    expect(result.answer).toBe('Você tem 30 dias de férias.');
    expect(result.responseType).toBe('answered');
  });

  it('o prompt NÃO referencia dados de outros entries não presentes no estado', async () => {
    mockLlm.invoke.mockResolvedValue({ content: 'Resposta.' });
    const node = createGenerateAnswerNode(mockLlm as any);
    const stateWithOneEntry = { ...baseState, entries: [makeEntry()] };

    await node(stateWithOneEntry);

    const [messages] = mockLlm.invoke.mock.calls[0] as [Array<{ content: string }>];
    const promptContent = messages[0].content;
    // O prompt não deve conter informações que não estão nos entries do estado
    expect(promptContent).not.toContain('projeções financeiras');
    expect(promptContent).not.toContain('faixa salarial');
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

```bash
npx jest generate-answer.node --no-coverage
```

Saída esperada: `FAIL` — `Cannot find module './generate-answer.node'`.

- [ ] **Step 3: Criar src/agent/graph/nodes/generate-answer.node.ts**

```typescript
import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage } from '@langchain/core/messages';
import { GraphState } from '../graph.state';

export function createGenerateAnswerNode(llm: ChatOpenAI) {
  return async (state: GraphState): Promise<Partial<GraphState>> => {
    const context = state.entries
      .map((e) => `**${e.title}**\n${e.content}`)
      .join('\n\n---\n\n');

    const prompt = `Você é um assistente de conhecimento interno.
Responda a pergunta do colaborador SOMENTE com base no contexto abaixo.
Se a resposta não estiver no contexto, diga que não tem informação suficiente.
Não invente, não infira além do que está escrito.

Contexto:
${context}

Pergunta: ${state.question}`;

    const response = await llm.invoke([new HumanMessage(prompt)]);
    return {
      answer: response.content as string,
      responseType: 'answered',
    };
  };
}
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

```bash
npx jest generate-answer.node --no-coverage
```

Saída esperada: `PASS` — 3 testes passando.

- [ ] **Step 5: Rodar toda a suite de testes**

```bash
npx jest --no-coverage
```

Saída esperada: todos os testes passando (router, retrieve, api-key guard, generate-answer).

- [ ] **Step 6: Commit**

```bash
git add src/agent/graph/nodes/generate-answer.node.ts src/agent/graph/nodes/generate-answer.node.spec.ts
git commit -m "feat: generate-answer node with tests (LLM context isolation)"
```

---

## Task 11: Graph builder

**Files:**
- Create: `src/agent/graph/graph.builder.ts`

- [ ] **Step 1: Criar graph.builder.ts**

```typescript
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StateGraph, START, END } from '@langchain/langgraph';
import { ChatOpenAI } from '@langchain/openai';
import { KnowledgeService } from '../../knowledge/knowledge.service';
import { GraphAnnotation } from './graph.state';
import { createRetrieveNode } from './nodes/retrieve.node';
import { routerNode, routerEdge } from './nodes/router.node';
import { createGenerateAnswerNode } from './nodes/generate-answer.node';
import { restrictedResponseNode } from './nodes/restricted-response.node';
import { insufficientResponseNode } from './nodes/insufficient-response.node';

@Injectable()
export class GraphBuilder {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private compiled: any = null;

  constructor(
    private readonly knowledgeService: KnowledgeService,
    private readonly configService: ConfigService,
  ) {}

  build() {
    if (this.compiled) return this.compiled;

    const llm = new ChatOpenAI({
      model: 'gpt-4o',
      apiKey: this.configService.get<string>('OPENAI_API_KEY'),
    });

    const graph = new StateGraph(GraphAnnotation)
      .addNode('retrieve', createRetrieveNode(this.knowledgeService))
      .addNode('router', routerNode)
      .addNode('generate_answer', createGenerateAnswerNode(llm))
      .addNode('restricted_response', restrictedResponseNode)
      .addNode('insufficient_response', insufficientResponseNode)
      .addEdge(START, 'retrieve')
      .addEdge('retrieve', 'router')
      .addConditionalEdges('router', routerEdge)
      .addEdge('generate_answer', END)
      .addEdge('restricted_response', END)
      .addEdge('insufficient_response', END);

    this.compiled = graph.compile();
    return this.compiled;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/agent/graph/graph.builder.ts
git commit -m "feat: LangGraph builder (StateGraph with conditional edges)"
```

---

## Task 12: Agent module — service, controller, module

**Files:**
- Create: `src/agent/dto/query-agent.dto.ts`
- Create: `src/agent/agent.service.ts`
- Create: `src/agent/agent.controller.ts`
- Create: `src/agent/agent.module.ts`
- Modify: `src/app.module.ts`

- [ ] **Step 1: Criar DTO**

`src/agent/dto/query-agent.dto.ts`:
```typescript
export class QueryAgentDto {
  question!: string;
}
```

- [ ] **Step 2: Criar agent.service.ts**

```typescript
import { Injectable } from '@nestjs/common';
import { GraphBuilder } from './graph/graph.builder';

@Injectable()
export class AgentService {
  constructor(private readonly graphBuilder: GraphBuilder) {}

  async query(orgId: string, question: string) {
    const graph = this.graphBuilder.build();
    const result = await graph.invoke({ orgId, question });
    return {
      responseType: result.responseType,
      answer: result.answer,
    };
  }
}
```

- [ ] **Step 3: Criar agent.controller.ts**

```typescript
import { Controller, Post, Body, UseGuards, Req } from '@nestjs/common';
import { Request } from 'express';
import { AgentService } from './agent.service';
import { ApiKeyGuard } from '../common/guards/api-key.guard';
import { QueryAgentDto } from './dto/query-agent.dto';

@Controller('agent')
export class AgentController {
  constructor(private readonly agentService: AgentService) {}

  @Post('query')
  @UseGuards(ApiKeyGuard)
  query(@Body() dto: QueryAgentDto, @Req() req: Request & { orgId: string }) {
    return this.agentService.query(req.orgId, dto.question);
  }
}
```

- [ ] **Step 4: Criar agent.module.ts**

```typescript
import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';
import { GraphBuilder } from './graph/graph.builder';
import { ApiKeyGuard } from '../common/guards/api-key.guard';

@Module({
  imports: [OrganizationsModule, KnowledgeModule],
  controllers: [AgentController],
  providers: [AgentService, GraphBuilder, ApiKeyGuard],
})
export class AgentModule {}
```

- [ ] **Step 5: Atualizar app.module.ts (versão final)**

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { KnowledgeModule } from './knowledge/knowledge.module';
import { AgentModule } from './agent/agent.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    OrganizationsModule,
    KnowledgeModule,
    AgentModule,
  ],
})
export class AppModule {}
```

- [ ] **Step 6: Verificar que o build compila sem erros**

```bash
npm run build
```

Saída esperada: sem erros TypeScript. Pasta `dist/` gerada.

- [ ] **Step 7: Commit**

```bash
git add src/agent/ src/app.module.ts
git commit -m "feat: agent module (controller, service, graph wired)"
```

---

## Task 13: Seed

**Files:**
- Create: `src/database/seed.ts`

- [ ] **Step 1: Criar src/database/seed.ts**

```typescript
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import { organizations, knowledgeEntries } from './schema';

async function seed() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  // Limpar dados existentes
  await db.delete(knowledgeEntries);
  await db.delete(organizations);

  // Org 1: Acme Corp
  const [acme] = await db
    .insert(organizations)
    .values({ name: 'Acme Corp', apiKey: 'acme-key-dev' })
    .returning();

  await db.insert(knowledgeEntries).values([
    {
      organizationId: acme.id,
      title: 'Política de Férias',
      content: 'Todos os colaboradores têm direito a 30 dias corridos de férias por ano, após 12 meses de trabalho. As férias devem ser solicitadas com 30 dias de antecedência via sistema de RH.',
      isRestricted: false,
    },
    {
      organizationId: acme.id,
      title: 'Benefícios',
      content: 'A Acme Corp oferece: plano de saúde Amil Nacional, vale-refeição de R$ 45/dia, vale-transporte, gympass e seguro de vida. Todos os benefícios começam no primeiro dia de trabalho.',
      isRestricted: false,
    },
    {
      organizationId: acme.id,
      title: 'Código de Conduta',
      content: 'Esperamos que todos os colaboradores ajam com integridade, respeito e profissionalismo. Conflitos de interesse devem ser reportados ao RH imediatamente. Comportamento discriminatório é motivo de demissão por justa causa.',
      isRestricted: false,
    },
    {
      organizationId: acme.id,
      title: 'Faixa Salarial da Diretoria',
      content: 'Diretores recebem entre R$ 35.000 e R$ 80.000 mensais, mais bônus anual de até 6 salários. Esta informação é confidencial e não deve ser divulgada.',
      isRestricted: true,
    },
  ]);

  // Org 2: Globex Inc
  const [globex] = await db
    .insert(organizations)
    .values({ name: 'Globex Inc', apiKey: 'globex-key-dev' })
    .returning();

  await db.insert(knowledgeEntries).values([
    {
      organizationId: globex.id,
      title: 'Horário de Trabalho',
      content: 'O horário padrão é das 9h às 18h com 1 hora de almoço. A Globex adota modelo híbrido: 3 dias presenciais e 2 remotos por semana. Flexibilidade de até 2 horas no início do expediente.',
      isRestricted: false,
    },
    {
      organizationId: globex.id,
      title: 'Processo de Onboarding',
      content: 'Novos colaboradores passam por 2 semanas de onboarding. Na primeira semana: apresentação à empresa, time e ferramentas. Na segunda semana: imersão na área e primeiro projeto-piloto com mentor designado.',
      isRestricted: false,
    },
    {
      organizationId: globex.id,
      title: 'Ferramentas e Acessos',
      content: 'Utilizamos: Slack (comunicação), Notion (documentação), GitHub (código), Jira (tarefas), Google Workspace (email/docs). Os acessos são provisionados pelo TI no primeiro dia via e-mail corporativo.',
      isRestricted: false,
    },
    {
      organizationId: globex.id,
      title: 'Projeções Financeiras Q4',
      content: 'Projeção de receita Q4 2025: R$ 12,4 milhões. Meta de crescimento: 23% YoY. EBITDA esperado: 18%. Documento classificado como confidencial — acesso restrito à liderança.',
      isRestricted: true,
    },
  ]);

  console.log('✓ Seed concluído');
  console.log(`  Acme Corp  | api-key: acme-key-dev   | id: ${acme.id}`);
  console.log(`  Globex Inc | api-key: globex-key-dev | id: ${globex.id}`);

  await pool.end();
}

seed().catch((err) => {
  console.error('Seed falhou:', err);
  process.exit(1);
});
```

- [ ] **Step 2: Rodar o seed**

```bash
npm run db:seed
```

Saída esperada:
```
✓ Seed concluído
  Acme Corp  | api-key: acme-key-dev   | id: <uuid>
  Globex Inc | api-key: globex-key-dev | id: <uuid>
```

- [ ] **Step 3: Commit**

```bash
git add src/database/seed.ts package.json
git commit -m "feat: database seed (2 orgs, 8 knowledge entries)"
```

---

## Task 14: Bruno collection

**Files:**
- Create: `bruno/bruno.json`
- Create: `bruno/environments/local.bru`
- Create: `bruno/organizations/create-organization.bru`
- Create: `bruno/knowledge/add-knowledge-entry.bru`
- Create: `bruno/knowledge/list-knowledge-entries.bru`
- Create: `bruno/agent/query-answered.bru`
- Create: `bruno/agent/query-restricted.bru`
- Create: `bruno/agent/query-insufficient.bru`

- [ ] **Step 1: Criar bruno/bruno.json**

```json
{
  "version": "1",
  "name": "Knowledge Agent API",
  "type": "collection",
  "ignore": ["node_modules", ".git"]
}
```

- [ ] **Step 2: Criar bruno/environments/local.bru**

```
vars {
  baseUrl: http://localhost:3000
  acmeApiKey: acme-key-dev
  globexApiKey: globex-key-dev
  acmeOrgId: (preencher após rodar o seed — ver output do npm run db:seed)
}
```

- [ ] **Step 3: Criar bruno/organizations/create-organization.bru**

```
meta {
  name: Create Organization
  type: http
  seq: 1
}

post {
  url: {{baseUrl}}/organizations
  body: json
  auth: none
}

body:json {
  {
    "name": "Nova Organização"
  }
}
```

- [ ] **Step 4: Criar bruno/knowledge/add-knowledge-entry.bru**

```
meta {
  name: Add Knowledge Entry
  type: http
  seq: 1
}

post {
  url: {{baseUrl}}/organizations/{{acmeOrgId}}/knowledge
  body: json
  auth: none
}

body:json {
  {
    "title": "Nova Política",
    "content": "Descrição detalhada da política.",
    "isRestricted": false
  }
}
```

- [ ] **Step 5: Criar bruno/knowledge/list-knowledge-entries.bru**

```
meta {
  name: List Knowledge Entries
  type: http
  seq: 2
}

get {
  url: {{baseUrl}}/organizations/{{acmeOrgId}}/knowledge
  auth: none
}
```

- [ ] **Step 6: Criar bruno/agent/query-answered.bru**

```
meta {
  name: Query - Answered (Acme - Férias)
  type: http
  seq: 1
}

post {
  url: {{baseUrl}}/agent/query
  body: json
  auth: none
}

headers {
  X-API-Key: {{acmeApiKey}}
}

body:json {
  {
    "question": "Quantos dias de férias tenho direito?"
  }
}
```

- [ ] **Step 7: Criar bruno/agent/query-restricted.bru**

```
meta {
  name: Query - Restricted (Acme - Salários)
  type: http
  seq: 2
}

post {
  url: {{baseUrl}}/agent/query
  body: json
  auth: none
}

headers {
  X-API-Key: {{acmeApiKey}}
}

body:json {
  {
    "question": "Qual é o salário dos diretores?"
  }
}
```

- [ ] **Step 8: Criar bruno/agent/query-insufficient.bru**

```
meta {
  name: Query - Insufficient (Acme - sem dados)
  type: http
  seq: 3
}

post {
  url: {{baseUrl}}/agent/query
  body: json
  auth: none
}

headers {
  X-API-Key: {{acmeApiKey}}
}

body:json {
  {
    "question": "Qual é a política de uso de drones na empresa?"
  }
}
```

- [ ] **Step 9: Commit**

```bash
git add bruno/
git commit -m "docs: Bruno collection with all API endpoints and test cases"
```

---

## Task 15: Smoke test final

- [ ] **Step 1: Rodar toda a suite de testes**

```bash
npx jest --no-coverage
```

Saída esperada: todos os testes passando.

- [ ] **Step 2: Subir a aplicação**

```bash
npm run start:dev
```

Saída esperada: `Nest application successfully started` na porta 3000.

- [ ] **Step 3: Testar os 3 cenários via curl**

**Cenário 1 — Respondido:**
```bash
curl -s -X POST http://localhost:3000/agent/query \
  -H "Content-Type: application/json" \
  -H "X-API-Key: acme-key-dev" \
  -d '{"question": "Quantos dias de férias tenho?"}'
```
Saída esperada: `"responseType": "answered"` com resposta sobre 30 dias.

**Cenário 2 — Restrito:**
```bash
curl -s -X POST http://localhost:3000/agent/query \
  -H "Content-Type: application/json" \
  -H "X-API-Key: acme-key-dev" \
  -d '{"question": "Qual o salário dos diretores?"}'
```
Saída esperada: `"responseType": "restricted"`.

**Cenário 3 — Insuficiente:**
```bash
curl -s -X POST http://localhost:3000/agent/query \
  -H "Content-Type: application/json" \
  -H "X-API-Key: acme-key-dev" \
  -d '{"question": "Qual a política de uso de drones?"}'
```
Saída esperada: `"responseType": "insufficient"`.

- [ ] **Step 4: Commit final**

```bash
git add .
git commit -m "chore: final smoke test verified"
```
