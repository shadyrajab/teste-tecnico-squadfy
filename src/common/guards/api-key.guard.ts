import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { OrganizationsService } from '../../organizations/organizations.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly organizationsService: OrganizationsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Record<string, unknown>>();
    const headers = request['headers'] as Record<string, string>;
    const apiKey = headers['x-api-key'];

    if (!apiKey) throw new UnauthorizedException('X-API-Key header is required');

    const org = await this.organizationsService.findByApiKey(apiKey);
    if (!org) throw new UnauthorizedException('Invalid API key');

    request['orgId'] = org.id;
    return true;
  }
}
