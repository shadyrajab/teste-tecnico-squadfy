import { ApiProperty } from '@nestjs/swagger';

export class QueryAgentDto {
  @ApiProperty({
    description: 'Pergunta a ser respondida pelo agente',
    example: 'Qual é a política de férias da empresa?',
  })
  question!: string;
}
