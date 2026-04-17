import { GraphState } from '../graph.state';

export function restrictedResponseNode(_state: GraphState): Partial<GraphState> {
  return {
    responseType: 'restricted',
    answer:
      'Esta informação é restrita e não pode ser compartilhada. ' +
      'Entre em contato com o responsável da área para mais detalhes.',
  };
}
