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
    embedding: null,
    createdAt: new Date(),
    ...overrides,
  };
}

const baseState = {
  orgId: 'org-1',
  question: 'pergunta?',
  entries: [] as KnowledgeEntry[],
  responseType: undefined as
    | 'answered'
    | 'restricted'
    | 'insufficient'
    | undefined,
  answer: undefined as string | undefined,
};

describe('routerNode', () => {
  it('retorna responseType insufficient quando entries está vazio', () => {
    const result = routerNode({ ...baseState, entries: [] });
    expect(result.responseType).toBe('insufficient');
  });

  it('retorna responseType restricted quando TODOS os entries são restritos', () => {
    const result = routerNode({
      ...baseState,
      entries: [
        makeEntry({ isRestricted: true }),
        makeEntry({ id: 'entry-2', isRestricted: true }),
      ],
    });
    expect(result.responseType).toBe('restricted');
  });

  it('retorna responseType answered quando todos os entries são públicos', () => {
    const result = routerNode({
      ...baseState,
      entries: [
        makeEntry({ isRestricted: false }),
        makeEntry({ id: 'entry-2', isRestricted: false }),
      ],
    });
    expect(result.responseType).toBe('answered');
  });

  it('retorna answered e filtra entries restritos quando há mix de públicos e restritos', () => {
    const publicEntry = makeEntry({ id: 'public', isRestricted: false });
    const restrictedEntry = makeEntry({ id: 'restricted', isRestricted: true });
    const result = routerNode({
      ...baseState,
      entries: [publicEntry, restrictedEntry],
    });
    expect(result.responseType).toBe('answered');
    expect(result.entries).toEqual([publicEntry]);
  });
});

describe('routerEdge', () => {
  it('retorna generate_answer quando responseType é answered', () => {
    expect(routerEdge({ ...baseState, responseType: 'answered' })).toBe(
      'generate_answer',
    );
  });

  it('retorna restricted_response quando responseType é restricted', () => {
    expect(routerEdge({ ...baseState, responseType: 'restricted' })).toBe(
      'restricted_response',
    );
  });

  it('retorna insufficient_response quando responseType é insufficient', () => {
    expect(routerEdge({ ...baseState, responseType: 'insufficient' })).toBe(
      'insufficient_response',
    );
  });
});
