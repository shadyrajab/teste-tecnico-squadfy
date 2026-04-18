# Knowledge Agent API

API de consulta à base de conhecimento organizacional via agente de IA. Organizações cadastram sua base de conhecimento e colaboradores consultam através de um agente que sabe o que pode responder, o que é restrito e quando não tem informação suficiente.

## Stack

- **NestJS 11** + TypeScript strict
- **PostgreSQL 16** + Drizzle ORM
- **LangGraph** (agente) + **GPT-4o** (geração de respostas)
- **Docker Compose** (banco de dados)

## Como rodar

### Pré-requisitos

- Node.js 20+
- Docker
- Chave de API da OpenAI

### 1. Variáveis de ambiente

```bash
cp .env.example .env
```

Preencha `OPENAI_API_KEY` com sua chave. O restante já está configurado para o Docker local.

### 2. Suba o banco

```bash
docker compose up -d
```

### 3. Inicie a API

As migrations são aplicadas automaticamente na inicialização.

```bash
npm install
npm run start:dev
```

### 4. Popule os dados de teste

```bash
npm run db:seed
```

O seed cria duas organizações com IDs fixos e 4 entradas de conhecimento cada (incluindo 1 restrita por organização):

| Organização | API Key | ID |
|---|---|---|
| Acme Corp | `acme-key-dev` | `aaaaaaaa-0000-0000-0000-000000000001` |
| Globex Inc | `globex-key-dev` | `bbbbbbbb-0000-0000-0000-000000000002` |

### 5. Documentação interativa

Acesse `http://localhost:3000/docs` para o Swagger UI. Clique em **Authorize** e insira uma das API keys acima.

A coleção Bruno está em `./bruno/` com o environment `local` pré-configurado (abra a pasta no Bruno e selecione o environment `local`).

---

## Decisões técnicas

### Autenticação por organização

Cada organização possui um `api_key` único no banco. O `ApiKeyGuard` resolve o header `X-API-Key` para um `orgId` e o injeta no request. Todo acesso à base de conhecimento usa esse `orgId` como filtro obrigatório na query — o isolamento é garantido na camada de dados, não na lógica de aplicação.

### Busca híbrida (FTS + pgvector + RRF)

A recuperação usa busca híbrida dentro do próprio PostgreSQL (via extensão `pgvector`), combinando dois métodos complementares:

- **Full-text search** (`tsvector` + `plainto_tsquery` com lógica OR): captura correspondências exatas de termos e variações morfológicas via dicionário português
- **Busca vetorial** (embeddings `text-embedding-3-small` 1536d + operador `<=>` cosine): captura similaridade semântica — encontra entradas relevantes mesmo quando a pergunta usa palavras diferentes das cadastradas

Os resultados de cada método (top 10 cada) são fundidos com **Reciprocal Rank Fusion** (`score = Σ 1/(k + rank)`, k=60), que é o padrão da literatura para híbridos. Os top 5 por score RRF são retornados.

FTS e geração do embedding da pergunta rodam em paralelo (`Promise.all`). O FTS roda no banco enquanto o embedding é gerado via API, eliminando latência serial.

A coluna `search_vector` é mantida por trigger `BEFORE INSERT OR UPDATE`. Embeddings são gerados na camada de serviço (requerem chamada externa à OpenAI) e armazenados na coluna `embedding vector(1536)` com índice HNSW (`vector_cosine_ops`).

### Grafo LangGraph

O agente usa um `StateGraph` com cinco nós:

```
START → retrieve → router → generate_answer     → END
                           → restricted_response  → END
                           → insufficient_response → END
```

- **retrieve**: consulta o banco via FTS filtrado por `orgId`
- **router**: decisão determinística (sem LLM) — classifica com base nas entradas retornadas
- **generate_answer**: único nó que chama o LLM; recebe apenas as entradas públicas como contexto
- **restricted_response / insufficient_response**: retornam respostas fixas, sem custo de LLM

O roteamento é intencionalmente determinístico: a classificação das três situações não depende do LLM, apenas da presença e flag `is_restricted` das entradas recuperadas. Isso torna o comportamento previsível e testável.

### Regra de restrição

Uma entrada marcada como `is_restricted` nunca é enviada ao LLM. O router filtra as entradas públicas antes de rotear para `generate_answer`. O `responseType: restricted` só é retornado quando **todos** os resultados da busca são restritos — se houver entradas públicas respondendo à pergunta, ela é respondida normalmente, ignorando as restritas. Isso evita que conteúdo confidencial "envenene" respostas sobre tópicos públicos.

### Migrations automáticas

`migrate()` do Drizzle é chamado no `useFactory` do `DatabaseModule`, antes de o NestJS expor qualquer rota. Isso garante que o banco esteja sempre no schema correto sem etapa manual.

### TypeScript strict

`"strict": true` no `tsconfig.json`. Nenhum `any` explícito no código de produção. O tipo do grafo compilado usa `ReturnType<typeof compileGraph>` para evitar a necessidade de declarar manualmente os type params complexos do `CompiledStateGraph`.

---

## Testes

```bash
npm test
```

17 testes, 5 suites. Cobertura focada na lógica crítica do agente:

### O que foi testado e por quê

**`router.node` (4 testes)** — É o núcleo da decisão do agente. Testa os quatro cenários de roteamento: sem entradas (insufficient), todas restritas (restricted), todas públicas (answered) e o caso mais sutil — mix de públicas e restritas, onde o router deve responder com as públicas e ignorar as restritas. Esse último caso é o que garante que conteúdo restrito não vaze indiretamente.

**`retrieve.node` (3 testes)** — Garante o isolamento entre organizações: a busca é sempre filtrada por `orgId`, nunca retorna entradas de outra organização, e retorna corretamente as entradas da org correta.

**`generate-answer.node` (3 testes)** — Verifica que o nó chama o LLM com o contexto correto, usa a pergunta original e retorna `responseType: answered`.

**`api-key.guard` (4 testes)** — Testa a porta de entrada da API: rejeita requests sem header, rejeita keys inválidas, resolve a key para o `orgId` correto e injeta no request.

O `app.controller` (default NestJS) tem 1 teste de sanidade e não é parte da lógica de negócio.

Não foram escritos testes para `restricted-response.node` e `insufficient-response.node` pois são funções triviais que retornam strings fixas — testar seria apenas verificar se uma constante é igual a si mesma.
