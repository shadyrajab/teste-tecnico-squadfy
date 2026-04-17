import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';
import { GraphBuilder } from './graph/graph.builder';
import { ApiKeyGuard } from '../common/guards/api-key.guard';

@Module({
  imports: [OrganizationsModule, KnowledgeModule],
  controllers: [AgentController],
  providers: [AgentService, GraphBuilder, ApiKeyGuard],
})
export class AgentModule {}
