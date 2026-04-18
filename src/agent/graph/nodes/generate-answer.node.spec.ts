import { ChatOpenAI } from '@langchain/openai';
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
    embedding: null,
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
    const node = createGenerateAnswerNode(mockLlm as unknown as ChatOpenAI);

    await node(baseState);

    const [messages] = mockLlm.invoke.mock.calls[0] as [
      Array<{ content: string }>,
    ];
    const promptContent = messages[0].content;
    expect(promptContent).toContain('Política de Férias');
    expect(promptContent).toContain('30 dias de férias por ano');
    expect(promptContent).toContain('Quantos dias de férias tenho?');
  });

  it('retorna a resposta do LLM como answer com responseType answered', async () => {
    mockLlm.invoke.mockResolvedValue({
      content: 'Você tem 30 dias de férias.',
    });
    const node = createGenerateAnswerNode(mockLlm as unknown as ChatOpenAI);

    const result = await node(baseState);

    expect(result.answer).toBe('Você tem 30 dias de férias.');
    expect(result.responseType).toBe('answered');
  });

  it('o prompt não contém dados que não estão nos entries do estado', async () => {
    mockLlm.invoke.mockResolvedValue({ content: 'Resposta.' });
    const node = createGenerateAnswerNode(mockLlm as unknown as ChatOpenAI);
    const stateWithOneEntry = { ...baseState, entries: [makeEntry()] };

    await node(stateWithOneEntry);

    const [messages] = mockLlm.invoke.mock.calls[0] as [
      Array<{ content: string }>,
    ];
    const promptContent = messages[0].content;
    expect(promptContent).not.toContain('projeções financeiras');
    expect(promptContent).not.toContain('faixa salarial');
  });
});
