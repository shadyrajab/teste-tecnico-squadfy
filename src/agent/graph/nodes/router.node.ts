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
