import { Injectable, OnModuleInit } from '@nestjs/common';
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

function compileGraph(knowledgeService: KnowledgeService, llm: ChatOpenAI) {
  return new StateGraph(GraphAnnotation)
    .addNode('retrieve', createRetrieveNode(knowledgeService))
    .addNode('router', routerNode)
    .addNode('generate_answer', createGenerateAnswerNode(llm))
    .addNode('restricted_response', restrictedResponseNode)
    .addNode('insufficient_response', insufficientResponseNode)
    .addEdge(START, 'retrieve')
    .addEdge('retrieve', 'router')
    .addConditionalEdges('router', routerEdge)
    .addEdge('generate_answer', END)
    .addEdge('restricted_response', END)
    .addEdge('insufficient_response', END)
    .compile();
}

@Injectable()
export class GraphBuilder implements OnModuleInit {
  private graph!: ReturnType<typeof compileGraph>;

  constructor(
    private readonly knowledgeService: KnowledgeService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit(): void {
    const llm = new ChatOpenAI({
      model: 'gpt-4o',
      apiKey: this.configService.get<string>('OPENAI_API_KEY'),
    });

    this.graph = compileGraph(this.knowledgeService, llm);
  }

  getGraph() {
    return this.graph;
  }
}
