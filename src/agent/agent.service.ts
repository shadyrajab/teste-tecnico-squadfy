import { Injectable } from '@nestjs/common';
import { GraphBuilder } from './graph/graph.builder';

@Injectable()
export class AgentService {
  constructor(private readonly graphBuilder: GraphBuilder) {}

  async query(orgId: string, question: string) {
    const result = await this.graphBuilder.getGraph().invoke({ orgId, question });
    return {
      responseType: result.responseType,
      answer: result.answer,
    };
  }
}
