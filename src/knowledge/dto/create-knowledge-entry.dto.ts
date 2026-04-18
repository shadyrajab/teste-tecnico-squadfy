import { ApiProperty } from '@nestjs/swagger';

export class CreateKnowledgeEntryDto {
  @ApiProperty({ description: 'Título da entrada', example: 'Política de Férias' })
  title!: string;

  @ApiProperty({
    description: 'Conteúdo da entrada de conhecimento',
    example: 'Os colaboradores têm direito a 30 dias corridos de férias por ano trabalhado.',
  })
  content!: string;

  @ApiProperty({
    description: 'Se true, o agente recusa responder perguntas sobre esta entrada',
    example: false,
    required: false,
  })
  isRestricted?: boolean;
}
