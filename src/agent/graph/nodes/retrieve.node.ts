import { KnowledgeService } from '../../../knowledge/knowledge.service';
import { GraphState } from '../graph.state';

export function createRetrieveNode(knowledgeService: KnowledgeService) {
  return async (state: GraphState): Promise<Partial<GraphState>> => {
    const entries = await knowledgeService.searchByOrg(state.orgId, state.question);
    return { entries };
  };
}
