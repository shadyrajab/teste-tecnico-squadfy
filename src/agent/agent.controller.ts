import { Controller, Post, Body, UseGuards, Req } from '@nestjs/common';
import { Request } from 'express';
import { AgentService } from './agent.service';
import { ApiKeyGuard } from '../common/guards/api-key.guard';
import { QueryAgentDto } from './dto/query-agent.dto';

@Controller('agent')
export class AgentController {
  constructor(private readonly agentService: AgentService) {}

  @Post('query')
  @UseGuards(ApiKeyGuard)
  query(@Body() dto: QueryAgentDto, @Req() req: Request & { orgId: string }) {
    return this.agentService.query(req.orgId, dto.question);
  }
}
