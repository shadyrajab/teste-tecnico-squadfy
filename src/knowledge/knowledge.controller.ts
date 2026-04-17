import { Controller, Post, Get, Body, Param } from '@nestjs/common';
import { KnowledgeService } from './knowledge.service';
import { CreateKnowledgeEntryDto } from './dto/create-knowledge-entry.dto';

@Controller('organizations/:orgId/knowledge')
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @Post()
  create(@Param('orgId') orgId: string, @Body() dto: CreateKnowledgeEntryDto) {
    return this.knowledgeService.create(orgId, dto);
  }

  @Get()
  list(@Param('orgId') orgId: string) {
    return this.knowledgeService.listByOrg(orgId);
  }
}
