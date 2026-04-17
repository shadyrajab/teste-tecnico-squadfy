import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage } from '@langchain/core/messages';
import { GraphState } from '../graph.state';

export function createGenerateAnswerNode(llm: ChatOpenAI) {
  return async (state: GraphState): Promise<Partial<GraphState>> => {
    const context = state.entries
      .map((e) => `**${e.title}**\n${e.content}`)
      .join('\n\n---\n\n');

    const prompt = `Você é um assistente de conhecimento interno.
Responda a pergunta do colaborador SOMENTE com base no contexto abaixo.
Se a resposta não estiver no contexto, diga que não tem informação suficiente.
Não invente, não infira além do que está escrito.

Contexto:
${context}

Pergunta: ${state.question}`;

    const response = await llm.invoke([new HumanMessage(prompt)]);
    return {
      answer: response.content as string,
      responseType: 'answered',
    };
  };
}
