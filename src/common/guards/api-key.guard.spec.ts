import { UnauthorizedException } from '@nestjs/common';
import { ExecutionContext } from '@nestjs/common';
import { ApiKeyGuard } from './api-key.guard';
import { OrganizationsService } from '../../organizations/organizations.service';

const mockOrganizationsService = {
  findByApiKey: jest.fn(),
};

function makeContext(headers: Record<string, string>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers }),
    }),
  } as unknown as ExecutionContext;
}

describe('ApiKeyGuard', () => {
  let guard: ApiKeyGuard;

  beforeEach(() => {
    guard = new ApiKeyGuard(
      mockOrganizationsService as unknown as OrganizationsService,
    );
    jest.clearAllMocks();
  });

  it('retorna true e injeta orgId quando a chave é válida', async () => {
    mockOrganizationsService.findByApiKey.mockResolvedValue({
      id: 'org-1',
      name: 'Acme',
    });
    const req: Record<string, unknown> = {
      headers: { 'x-api-key': 'valid-key' },
    };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;

    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
    expect(req['orgId']).toBe('org-1');
    expect(mockOrganizationsService.findByApiKey).toHaveBeenCalledWith(
      'valid-key',
    );
  });

  it('lança UnauthorizedException para chave inválida', async () => {
    mockOrganizationsService.findByApiKey.mockResolvedValue(null);
    await expect(
      guard.canActivate(makeContext({ 'x-api-key': 'bad-key' })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('lança UnauthorizedException quando header não está presente', async () => {
    await expect(guard.canActivate(makeContext({}))).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
