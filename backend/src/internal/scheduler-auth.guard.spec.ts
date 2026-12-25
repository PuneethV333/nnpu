import {
  ExecutionContext,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { SchedulerAuthGuard } from './scheduler-auth.guard';

jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn(),
}));

const MockedOAuth2Client = OAuth2Client as unknown as jest.Mock;

const SCHEDULER_EMAIL = 'scheduler-invoker@project.iam.gserviceaccount.com';
const AUDIENCE = 'https://nnpu-backend-xyz-uc.a.run.app';

describe('SchedulerAuthGuard', () => {
  let guard: SchedulerAuthGuard;
  let verifyIdToken: jest.Mock;
  let configValues: Record<string, string | undefined>;
  let logger: {
    log: jest.Mock;
    warn: jest.Mock;
    error: jest.Mock;
    verbose: jest.Mock;
    debug: jest.Mock;
    logEvent: jest.Mock;
  };

  const ctx = (authorization?: string): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          headers: authorization ? { authorization } : {},
        }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    configValues = {
      CRON_AUDIENCE: AUDIENCE,
      SCHEDULER_SA_EMAIL: SCHEDULER_EMAIL,
    };
    verifyIdToken = jest.fn().mockResolvedValue({
      getPayload: () => ({
        email: SCHEDULER_EMAIL,
        email_verified: true,
      }),
    });
    MockedOAuth2Client.mockImplementation(() => ({ verifyIdToken }));

    const config = {
      get: jest.fn((key: string) => configValues[key]),
    } as unknown as ConfigService;
    logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      verbose: jest.fn(),
      debug: jest.fn(),
      logEvent: jest.fn(),
    };

    guard = new SchedulerAuthGuard(config, logger);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('accepts a valid OIDC token from the configured scheduler service account', async () => {
    await expect(guard.canActivate(ctx('Bearer good-token'))).resolves.toBe(
      true,
    );
    expect(verifyIdToken).toHaveBeenCalledWith({
      idToken: 'good-token',
      audience: AUDIENCE,
    });
  });

  it('rejects a missing bearer token', async () => {
    await expect(guard.canActivate(ctx())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  it('rejects an invalid token', async () => {
    verifyIdToken.mockRejectedValue(new Error('invalid token'));

    await expect(
      guard.canActivate(ctx('Bearer bad-token')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token from a different service account', async () => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => ({
        email: 'someone-else@project.iam.gserviceaccount.com',
        email_verified: true,
      }),
    });

    await expect(
      guard.canActivate(ctx('Bearer good-token')),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a token whose email is not verified', async () => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => ({
        email: SCHEDULER_EMAIL,
        email_verified: false,
      }),
    });

    await expect(
      guard.canActivate(ctx('Bearer good-token')),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it.each([
    ['CRON_AUDIENCE', 'CRON_AUDIENCE'],
    ['SCHEDULER_SA_EMAIL', 'SCHEDULER_SA_EMAIL'],
  ])('fails closed when %s is not configured', async (label, key) => {
    delete configValues[key];

    await expect(
      guard.canActivate(ctx('Bearer good-token')),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining(`${label}`),
    );
    expect(verifyIdToken).not.toHaveBeenCalled();
  });
});
