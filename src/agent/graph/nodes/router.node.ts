import { GraphState } from '../graph.state';

export function routerNode(state: GraphState): Partial<GraphState> {
  if (state.entries.length === 0) return { responseType: 'insufficient' };
  const publicEntries = state.entries.filter((e) => !e.isRestricted);
  if (publicEntries.length > 0) return { responseType: 'answered', entries: publicEntries };
  return { responseType: 'restricted' };
}

export function routerEdge(state: GraphState): string {
  if (state.responseType === 'answered') return 'generate_answer';
  if (state.responseType === 'restricted') return 'restricted_response';
  return 'insufficient_response';
}
