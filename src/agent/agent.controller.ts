import { Controller, Post, Body, UseGuards, Req } from '@nestjs/common';
import { ApiSecurity, ApiOperation, ApiBody, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AgentService } from './agent.service';
import { ApiKeyGuard } from '../common/guards/api-key.guard';
import { QueryAgentDto } from './dto/query-agent.dto';

@ApiTags('agent')
@Controller('agent')
export class AgentController {
  constructor(private readonly agentService: AgentService) {}

  @Post('query')
  @UseGuards(ApiKeyGuard)
  @ApiSecurity('X-API-Key')
  @ApiOperation({ summary: 'Consulta a base de conhecimento via agente de IA' })
  @ApiBody({ type: QueryAgentDto })
  @ApiResponse({
    status: 200,
    description: 'Resposta do agente — um dos três tipos possíveis',
    content: {
      'application/json': {
        examples: {
          answered: {
            summary: 'Pergunta respondida com sucesso',
            value: {
              responseType: 'answered',
              answer: 'A política de férias prevê 30 dias corridos por ano trabalhado.',
            },
          },
          restricted: {
            summary: 'Informação existe mas é restrita',
            value: {
              responseType: 'restricted',
              answer: 'Esta informação é confidencial e não pode ser compartilhada.',
            },
          },
          insufficient: {
            summary: 'Conhecimento insuficiente para responder',
            value: {
              responseType: 'insufficient',
              answer: 'Não há informações suficientes na base de conhecimento para responder a esta pergunta.',
            },
          },
        },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'X-API-Key inválida ou ausente' })
  query(@Body() dto: QueryAgentDto, @Req() req: Request & { orgId: string }) {
    return this.agentService.query(req.orgId, dto.question);
  }
}
