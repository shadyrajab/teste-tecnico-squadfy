import { createRetrieveNode } from './retrieve.node';
import { KnowledgeEntry } from '../../../database/schema';
import { KnowledgeService } from '../../../knowledge/knowledge.service';

function makeEntry(orgId: string): KnowledgeEntry {
  return {
    id: 'entry-1',
    organizationId: orgId,
    title: 'Título',
    content: 'Conteúdo',
    isRestricted: false,
    searchVector: null,
    embedding: null,
    createdAt: new Date(),
  };
}

const baseState = {
  orgId: 'org-a',
  question: 'política de férias',
  entries: [] as KnowledgeEntry[],
  responseType: undefined as
    | 'answered'
    | 'restricted'
    | 'insufficient'
    | undefined,
  answer: undefined as string | undefined,
};

describe('createRetrieveNode', () => {
  const mockKnowledgeService = { searchByOrg: jest.fn() };

  beforeEach(() => jest.clearAllMocks());

  it('chama searchByOrg com orgId e question corretos', async () => {
    mockKnowledgeService.searchByOrg.mockResolvedValue([]);
    const node = createRetrieveNode(
      mockKnowledgeService as unknown as KnowledgeService,
    );

    await node({ ...baseState, orgId: 'org-abc', question: 'férias?' });

    expect(mockKnowledgeService.searchByOrg).toHaveBeenCalledWith(
      'org-abc',
      'férias?',
    );
  });

  it('retorna os entries da org correta', async () => {
    const orgAEntry = makeEntry('org-a');
    mockKnowledgeService.searchByOrg.mockResolvedValue([orgAEntry]);
    const node = createRetrieveNode(
      mockKnowledgeService as unknown as KnowledgeService,
    );

    const result = await node({ ...baseState, orgId: 'org-a' });

    expect(result.entries).toEqual([orgAEntry]);
  });

  it('não retorna entries de outra organização', async () => {
    mockKnowledgeService.searchByOrg.mockImplementation((orgId: string) => {
      if (orgId === 'org-b') return Promise.resolve([]);
      return Promise.resolve([makeEntry(orgId)]);
    });
    const node = createRetrieveNode(
      mockKnowledgeService as unknown as KnowledgeService,
    );

    const result = await node({ ...baseState, orgId: 'org-b' });

    expect(result.entries).toEqual([]);
  });
});
