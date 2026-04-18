import { ApiProperty } from '@nestjs/swagger';

export class CreateOrganizationDto {
  @ApiProperty({ description: 'Nome da organização', example: 'Acme Corp' })
  name!: string;
}
