import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage } from '@langchain/core/messages';
import { GraphState } from '../graph.state';

export function createGenerateAnswerNode(llm: ChatOpenAI) {
  return async (state: GraphState): Promise<Partial<GraphState>> => {
    const context = state.entries
      .map((e) => `**${e.title}**\n${e.content}`)
      .join('\n\n---\n\n');

    const prompt = `Você é um assistente de conhecimento interno de uma empresa.
As informações abaixo fazem parte da base de conhecimento oficial da organização.

Responda a pergunta de forma direta e objetiva, usando APENAS as informações do contexto.
Interprete a pergunta como uma dúvida geral sobre políticas e procedimentos da empresa — não como uma situação pessoal do colaborador.
Não adicione ressalvas desnecessárias se a informação estiver presente no contexto.
Não invente nem infira informações que não estejam no contexto.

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
