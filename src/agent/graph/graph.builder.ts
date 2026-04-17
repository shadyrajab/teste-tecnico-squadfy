import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StateGraph, START, END } from '@langchain/langgraph';
import { ChatOpenAI } from '@langchain/openai';
import { KnowledgeService } from '../../knowledge/knowledge.service';
import { GraphAnnotation } from './graph.state';
import { createRetrieveNode } from './nodes/retrieve.node';
import { routerNode, routerEdge } from './nodes/router.node';
import { createGenerateAnswerNode } from './nodes/generate-answer.node';
import { restrictedResponseNode } from './nodes/restricted-response.node';
import { insufficientResponseNode } from './nodes/insufficient-response.node';

@Injectable()
export class GraphBuilder {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private compiled: any = null;

  constructor(
    private readonly knowledgeService: KnowledgeService,
    private readonly configService: ConfigService,
  ) {}

  build() {
    if (this.compiled) return this.compiled;

    const llm = new ChatOpenAI({
      model: 'gpt-4o',
      apiKey: this.configService.get<string>('OPENAI_API_KEY'),
    });

    const graph = new StateGraph(GraphAnnotation)
      .addNode('retrieve', createRetrieveNode(this.knowledgeService))
      .addNode('router', routerNode)
      .addNode('generate_answer', createGenerateAnswerNode(llm))
      .addNode('restricted_response', restrictedResponseNode)
      .addNode('insufficient_response', insufficientResponseNode)
      .addEdge(START, 'retrieve')
      .addEdge('retrieve', 'router')
      .addConditionalEdges('router', routerEdge)
      .addEdge('generate_answer', END)
      .addEdge('restricted_response', END)
      .addEdge('insufficient_response', END);

    this.compiled = graph.compile();
    return this.compiled;
  }
}
