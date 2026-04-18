import { Controller, Post, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBody, ApiResponse } from '@nestjs/swagger';
import { randomUUID } from 'crypto';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';

@ApiTags('Organizations')
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post()
  @ApiOperation({ summary: 'Cria uma nova organização' })
  @ApiBody({ type: CreateOrganizationDto })
  @ApiResponse({
    status: 201,
    description: 'Organização criada com sucesso',
    schema: {
      example: {
        id: '5b310344-8970-4793-8560-bcd6f6d9c481',
        name: 'Acme Corp',
        apiKey: 'org_a1b2c3d4e5f6a1b2c3d4e5f6',
        createdAt: '2026-04-17T00:00:00.000Z',
      },
    },
  })
  create(@Body() dto: CreateOrganizationDto) {
    const apiKey = `org_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
    return this.organizationsService.create(dto.name, apiKey);
  }
}
