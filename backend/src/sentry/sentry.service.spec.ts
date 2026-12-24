import { ConfigService } from '@nestjs/config';
import { LoggerService } from '@/logger/logger.service';
import { SentryService } from './sentry.service';

const makeConfig = (
  values: Record<string, string | undefined>,
): ConfigService =>
  ({
    get: (key: string) => values[key],
  }) as unknown as ConfigService;

const makeLogger = (): LoggerService =>
  ({
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }) as unknown as LoggerService;

describe('SentryService', () => {
  it('soft-fails when SENTRY_DSN is absent or empty', () => {
    for (const dsn of [undefined, '']) {
      const log = jest.fn();
      const service = new SentryService(
        makeConfig({ SENTRY_DSN: dsn, NODE_ENV: 'production' }),
        { log, warn: jest.fn(), error: jest.fn() } as unknown as LoggerService,
      );

      expect(() => service.init()).not.toThrow();
      expect(log).toHaveBeenCalledWith(
        'SENTRY_DSN not configured — Sentry error capture disabled.',
        'SentryService',
      );
    }
  });

  it('defaults sample rates to 0, matching the Joi schema defaults', () => {
    const service = new SentryService(
      makeConfig({}),
      makeLogger(),
    ) as unknown as {
      sampleRate: (key: string) => number;
    };

    expect(service.sampleRate('SENTRY_TRACES_SAMPLE_RATE')).toBe(0);
    expect(service.sampleRate('SENTRY_PROFILES_SAMPLE_RATE')).toBe(0);
  });

  it('clamps configured sample rates into [0, 1] and warns on invalid values', () => {
    const warn = jest.fn();
    const service = new SentryService(
      makeConfig({
        SENTRY_TRACES_SAMPLE_RATE: '2',
        SENTRY_PROFILES_SAMPLE_RATE: 'not-a-number',
      }),
      { log: jest.fn(), warn, error: jest.fn() } as unknown as LoggerService,
    ) as unknown as { sampleRate: (key: string) => number };

    expect(service.sampleRate('SENTRY_TRACES_SAMPLE_RATE')).toBe(1);
    expect(service.sampleRate('SENTRY_PROFILES_SAMPLE_RATE')).toBe(0);
    expect(warn).toHaveBeenCalled();
  });

  it('sanitizes headers, extra, tags, breadcrumbs and user in beforeSend', () => {
    const service = new SentryService(
      makeConfig({ NODE_ENV: 'production' }),
      makeLogger(),
    ) as unknown as {
      beforeSend: (event: Record<string, unknown>) => Record<string, unknown>;
    };

    const event = {
      request: {
        url: 'https://api.example.com/students?token=abc&page=2',
        headers: { authorization: 'Bearer x', 'x-safe': '1' },
        query_string: 'token=abc&page=2',
      },
      extra: { headers: { cookie: 'sid=1' }, authId: 'nnpu1' },
      tags: { accessToken: 'abc', route: '/api' },
      breadcrumbs: [{ data: { refresh_token: 'r', url: '/api' } }],
      user: { authId: 'nnpu1', id: 'u1' },
    };

    const result = service.beforeSend(event);

    expect(result).toEqual({
      request: {
        url: 'https://api.example.com/students?token=[Filtered]&page=2',
        headers: { authorization: '[Filtered]', 'x-safe': '1' },
        query_string: 'token=[Filtered]&page=2',
      },
      extra: { headers: { cookie: '[Filtered]' }, authId: '[Filtered]' },
      tags: { accessToken: '[Filtered]', route: '/api' },
      breadcrumbs: [{ data: { refresh_token: '[Filtered]', url: '/api' } }],
      user: { authId: '[Filtered]', id: 'u1' },
    });
  });

  it('drops all events in the test environment', () => {
    const service = new SentryService(
      makeConfig({ NODE_ENV: 'test' }),
      makeLogger(),
    ) as unknown as {
      beforeSend: (event: Record<string, unknown>) => unknown;
    };

    expect(service.beforeSend({ message: 'boom' })).toBeNull();
  });
});
