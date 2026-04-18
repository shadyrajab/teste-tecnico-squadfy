import { Controller, Post, Get, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBody, ApiParam, ApiResponse } from '@nestjs/swagger';
import { KnowledgeService } from './knowledge.service';
import { CreateKnowledgeEntryDto } from './dto/create-knowledge-entry.dto';

@ApiTags('Knowledge')
@Controller('organizations/:orgId/knowledge')
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @Post()
  @ApiOperation({ summary: 'Adiciona uma entrada à base de conhecimento da organização' })
  @ApiParam({ name: 'orgId', description: 'ID da organização', example: '5b310344-8970-4793-8560-bcd6f6d9c481' })
  @ApiBody({ type: CreateKnowledgeEntryDto })
  @ApiResponse({
    status: 201,
    description: 'Entrada criada com sucesso',
    schema: {
      example: {
        id: 'a1b2c3d4-0000-0000-0000-000000000001',
        organizationId: '5b310344-8970-4793-8560-bcd6f6d9c481',
        title: 'Política de Férias',
        content: 'Os colaboradores têm direito a 30 dias corridos de férias por ano trabalhado.',
        isRestricted: false,
        createdAt: '2026-04-17T00:00:00.000Z',
      },
    },
  })
  create(@Param('orgId') orgId: string, @Body() dto: CreateKnowledgeEntryDto) {
    return this.knowledgeService.create(orgId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Lista todas as entradas de conhecimento da organização' })
  @ApiParam({ name: 'orgId', description: 'ID da organização', example: '5b310344-8970-4793-8560-bcd6f6d9c481' })
  @ApiResponse({
    status: 200,
    description: 'Lista de entradas',
    schema: {
      example: [
        {
          id: 'a1b2c3d4-0000-0000-0000-000000000001',
          organizationId: '5b310344-8970-4793-8560-bcd6f6d9c481',
          title: 'Política de Férias',
          content: 'Os colaboradores têm direito a 30 dias corridos de férias por ano trabalhado.',
          isRestricted: false,
          createdAt: '2026-04-17T00:00:00.000Z',
        },
      ],
    },
  })
  list(@Param('orgId') orgId: string) {
    return this.knowledgeService.listByOrg(orgId);
  }
}
