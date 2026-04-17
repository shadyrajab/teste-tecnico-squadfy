import { GraphState } from '../graph.state';

export function insufficientResponseNode(_state: GraphState): Partial<GraphState> {
  return {
    responseType: 'insufficient',
    answer:
      'Não encontrei informações suficientes na base de conhecimento ' +
      'para responder esta pergunta com segurança.',
  };
}
