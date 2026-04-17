import { Controller, Post, Body } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';

@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post()
  create(@Body() dto: CreateOrganizationDto) {
    const apiKey = `org_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
    return this.organizationsService.create(dto.name, apiKey);
  }
}
