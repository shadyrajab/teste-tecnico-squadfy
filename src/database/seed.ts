import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { Pool } from 'pg';
import { OpenAIEmbeddings } from '@langchain/openai';
import * as schema from './schema';
import { organizations, knowledgeEntries } from './schema';

async function seed() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  const embeddings = new OpenAIEmbeddings({
    model: 'text-embedding-3-small',
    apiKey: process.env.OPENAI_API_KEY,
  });

  async function embedEntries(entries: { id: string; title: string; content: string }[]) {
    const texts = entries.map((e) => `${e.title} ${e.content}`);
    const vectors = await embeddings.embedDocuments(texts);
    await Promise.all(
      entries.map((entry, idx) =>
        db.update(knowledgeEntries).set({ embedding: vectors[idx] }).where(eq(knowledgeEntries.id, entry.id)),
      ),
    );
  }

  await db.delete(knowledgeEntries);
  await db.delete(organizations);

  const [acme] = await db
    .insert(organizations)
    .values({ id: 'aaaaaaaa-0000-0000-0000-000000000001', name: 'Acme Corp', apiKey: 'acme-key-dev' })
    .returning();

  const acmeEntries = await db.insert(knowledgeEntries).values([
    {
      organizationId: acme.id,
      title: 'Política de Férias',
      content:
        'Todos os colaboradores têm direito a 30 dias corridos de férias por ano, após 12 meses de trabalho. As férias devem ser solicitadas com 30 dias de antecedência via sistema de RH.',
      isRestricted: false,
    },
    {
      organizationId: acme.id,
      title: 'Benefícios',
      content:
        'A Acme Corp oferece: plano de saúde Amil Nacional, vale-refeição de R$ 45/dia, vale-transporte, gympass e seguro de vida. Todos os benefícios começam no primeiro dia de trabalho.',
      isRestricted: false,
    },
    {
      organizationId: acme.id,
      title: 'Código de Conduta',
      content:
        'Esperamos que todos os colaboradores ajam com integridade, respeito e profissionalismo. Conflitos de interesse devem ser reportados ao RH imediatamente. Comportamento discriminatório é motivo de demissão por justa causa.',
      isRestricted: false,
    },
    {
      organizationId: acme.id,
      title: 'Faixa Salarial da Diretoria',
      content:
        'Diretores recebem entre R$ 35.000 e R$ 80.000 mensais, mais bônus anual de até 6 salários. Esta informação é confidencial e não deve ser divulgada.',
      isRestricted: true,
    },
  ]).returning();
  await embedEntries(acmeEntries);

  const [globex] = await db
    .insert(organizations)
    .values({ id: 'bbbbbbbb-0000-0000-0000-000000000002', name: 'Globex Inc', apiKey: 'globex-key-dev' })
    .returning();

  const globexEntries = await db.insert(knowledgeEntries).values([
    {
      organizationId: globex.id,
      title: 'Horário de Trabalho',
      content:
        'O horário padrão é das 9h às 18h com 1 hora de almoço. A Globex adota modelo híbrido: 3 dias presenciais e 2 remotos por semana. Flexibilidade de até 2 horas no início do expediente.',
      isRestricted: false,
    },
    {
      organizationId: globex.id,
      title: 'Processo de Onboarding',
      content:
        'Novos colaboradores passam por 2 semanas de onboarding. Na primeira semana: apresentação à empresa, time e ferramentas. Na segunda semana: imersão na área e primeiro projeto-piloto com mentor designado.',
      isRestricted: false,
    },
    {
      organizationId: globex.id,
      title: 'Ferramentas e Acessos',
      content:
        'Utilizamos: Slack (comunicação), Notion (documentação), GitHub (código), Jira (tarefas), Google Workspace (email/docs). Os acessos são provisionados pelo TI no primeiro dia via e-mail corporativo.',
      isRestricted: false,
    },
    {
      organizationId: globex.id,
      title: 'Projeções Financeiras Q4',
      content:
        'Projeção de receita Q4 2025: R$ 12,4 milhões. Meta de crescimento: 23% YoY. EBITDA esperado: 18%. Documento classificado como confidencial — acesso restrito à liderança.',
      isRestricted: true,
    },
  ]).returning();
  await embedEntries(globexEntries);

  console.log('✓ Seed concluído');
  console.log(`  Acme Corp  | api-key: acme-key-dev   | id: ${acme.id}`);
  console.log(`  Globex Inc | api-key: globex-key-dev | id: ${globex.id}`);

  await pool.end();
}

seed().catch((err) => {
  console.error('Seed falhou:', err);
  process.exit(1);
});
