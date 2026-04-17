# Knowledge Agent API — Design Spec

**Date:** 2026-04-16
**Status:** Approved

---

## Overview

API NestJS + TypeScript strict que expõe um agente de IA para consulta de bases de conhecimento organizacionais. Cada organização cadastra seu conhecimento; colaboradores consultam via endpoint autenticado por API Key. O agente sabe distinguir três situações: conhecimento disponível, conhecimento restrito, e conhecimento insuficiente.

---

## Stack

| camada | tecnologia |
|---|---|
| Framework | NestJS 11 + TypeScript strict |
| ORM | Drizzle ORM |
| Banco | PostgreSQL 16 |
| Agente | LangGraph JS (`@langchain/langgraph`) |
| LLM | OpenAI GPT-4o (`@langchain/openai`) |
| Testes | Jest (já presente no projeto) |
| Documentação API | Bruno |
| Infraestrutura local | Docker Compose (somente Postgres) |

---

## Modelo de Dados

### `organizations`

| coluna | tipo | notas |
|---|---|---|
| id | uuid | PK, gerado |
| name | text | not null |
| api_key | text | unique, not null |
| created_at | timestamptz | default now() |

### `knowledge_entries`

| coluna | tipo | notas |
|---|---|---|
| id | uuid | PK, gerado |
| organization_id | uuid | FK → organizations, not null |
| title | text | not null |
| content | text | not null |
| is_restricted | boolean | default false, not null |
| search_vector | tsvector | coluna gerada via trigger sobre `title \|\| ' ' \|\| content` |
| created_at | timestamptz | default now() |

**Índice:** GIN sobre `search_vector` para full-text search eficiente.

**Isolamento:** toda query ao banco filtra `WHERE organization_id = $orgId`. Nenhuma query cross-org é possível pela camada de serviço.

---

## Grafo LangGraph

### Estado (`GraphState`)

```typescript
interface GraphState {
  orgId: string;
  question: string;
  entries: KnowledgeEntry[];
  responseType: 'answered' | 'restricted' | 'insufficient';
  answer: string;
}
```

### Nós e fluxo

```
[START]
   │
   ▼
┌──────────────┐
│   retrieve   │  busca full-text (tsvector) filtrando por orgId
└──────────────┘
   │
   ▼
┌──────────────┐   entries vazio     ┌─────────────────────┐
│    router    │ ──────────────────► │ insufficient_response│ → [END]
└──────────────┘                     └─────────────────────┘
   │           │   algum restrito    ┌─────────────────────┐
   │           │ ──────────────────► │ restricted_response  │ → [END]
   │                                 └─────────────────────┘
   │           entries normais
   ▼
┌──────────────┐
│generate_answer│  chama GPT-4o com contexto estritamente limitado
└──────────────┘
   │
   ▼
 [END]
```

### Regras do router (determinísticas, sem LLM)

Avaliadas em ordem de prioridade:

1. `entries.length === 0` → `insufficient`
2. `entries.some(e => e.is_restricted)` → `restricted` *(se a busca retornar mistura de restritas e normais, a presença de qualquer entry restrita força `restricted` — abordagem conservadora)*
3. caso contrário → `answered`

`generate_answer` só é alcançado quando **todas** as entries são não-restritas.

### Prompt de `generate_answer`

```
Você é um assistente de conhecimento interno.
Responda a pergunta do colaborador SOMENTE com base no contexto abaixo.
Se a resposta não estiver no contexto, diga que não tem informação suficiente.
Não invente, não infira além do que está escrito.

Contexto:
{entries concatenados}

Pergunta: {question}
```

### Nós sem LLM

- **`restricted_response`**: retorna mensagem fixa indicando que o conteúdo é restrito.
- **`insufficient_response`**: retorna mensagem fixa indicando que não há conhecimento suficiente.

---

## API

### Autenticação

Header `X-API-Key: <chave>` em todas as rotas do agente. O `ApiKeyGuard` resolve a chave para um `orgId` e injeta no request. Chave inválida → 401.

### Endpoints

| método | rota | auth | descrição |
|---|---|---|---|
| `POST` | `/agent/query` | X-API-Key | consulta ao agente |
| `POST` | `/organizations` | — | cria organização |
| `POST` | `/organizations/:id/knowledge` | — | adiciona entrada de conhecimento |
| `GET` | `/organizations/:id/knowledge` | — | lista entradas da org |

### Payload `/agent/query`

**Request:**
```json
{
  "question": "Qual é a política de férias?"
}
```

**Response:**
```json
{
  "responseType": "answered" | "restricted" | "insufficient",
  "answer": "string"
}
```

---

## Estrutura de Módulos

```
src/
├── agent/
│   ├── agent.module.ts
│   ├── agent.controller.ts
│   ├── agent.service.ts
│   └── graph/
│       ├── graph.builder.ts
│       ├── graph.state.ts
│       └── nodes/
│           ├── retrieve.node.ts
│           ├── router.node.ts
│           ├── generate-answer.node.ts
│           ├── restricted-response.node.ts
│           └── insufficient-response.node.ts
├── organizations/
│   ├── organizations.module.ts
│   ├── organizations.controller.ts
│   └── organizations.service.ts
├── knowledge/
│   ├── knowledge.module.ts
│   ├── knowledge.controller.ts
│   └── knowledge.service.ts
├── database/
│   ├── database.module.ts
│   ├── schema.ts
│   └── migrations/
└── common/
    └── guards/
        └── api-key.guard.ts
```

**Regra:** toda lógica de negócio vive em Services e nos nós do grafo. Controllers só recebem e delegam.

---

## Infraestrutura

### `docker-compose.yml`

Somente PostgreSQL 16. O NestJS roda localmente via `npm run start:dev`.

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

### `.env`

```
DATABASE_URL=postgresql://squadfy:squadfy@localhost:5432/squadfy
OPENAI_API_KEY=sk-...
```

### Scripts

```json
"db:migrate": "drizzle-kit migrate",
"db:seed":    "ts-node src/database/seed.ts",
"db:studio":  "drizzle-kit studio"
```

---

## Seed

2 organizações com API keys fixas (para uso direto no Bruno):

- **Acme Corp** — `api-key: acme-key-dev`
  - 3 entradas normais (ex: política de férias, benefícios, código de conduta)
  - 1 entrada restrita (ex: faixa salarial da diretoria)
- **Globex Inc** — `api-key: globex-key-dev`
  - 3 entradas normais (ex: horário de trabalho, processo de onboarding, ferramentas)
  - 1 entrada restrita (ex: projeções financeiras Q4)

---

## Testes Unitários

Foco na lógica crítica do agente:

| unidade | casos |
|---|---|
| `router.node.ts` | entries vazio → `insufficient`; entry com `is_restricted=true` → `restricted`; entries normais → `answered` |
| `retrieve.node.ts` | filtra por `orgId`; não retorna entries de outra org (mock do DB) |
| `api-key.guard.ts` | chave válida → passa com orgId; chave inválida → lança UnauthorizedException |
| `generate-answer.node.ts` | prompt montado contém SOMENTE os entries recuperados (mock do LLM) |

**Justificativa:** esses 4 cobrem as três regras de negócio mais críticas — isolamento entre orgs, routing correto das 3 situações, e garantia de que o LLM não recebe contexto além do permitido.

---

## TypeScript

O `tsconfig.json` atual tem `noImplicitAny: false` — será corrigido para `strict: true` para atender o requisito do teste.
