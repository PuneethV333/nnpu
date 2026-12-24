import {
  isSensitiveKey,
  sanitizeHeaders,
  sanitizeUrl,
  sanitizeValue,
  REDACTED,
} from './sentry-sanitize.util';

describe('sentry-sanitize.util', () => {
  it('matches sensitive keys regardless of casing or separators', () => {
    expect(isSensitiveKey('Authorization')).toBe(true);
    expect(isSensitiveKey('access_token')).toBe(true);
    expect(isSensitiveKey('refresh-token')).toBe(true);
    expect(isSensitiveKey('newPassword')).toBe(true);
    expect(isSensitiveKey('x-api-key')).toBe(true);
    expect(isSensitiveKey('route')).toBe(false);
    expect(isSensitiveKey('tokenCount')).toBe(false);
  });

  it('redacts secret headers while preserving safe ones', () => {
    expect(
      sanitizeHeaders({
        authorization: 'Bearer secret',
        cookie: 'a=b',
        'user-agent': 'jest',
      }),
    ).toEqual({
      authorization: REDACTED,
      cookie: REDACTED,
      'user-agent': 'jest',
    });
  });

  it('recursively scrubs nested objects and arrays', () => {
    expect(
      sanitizeValue({
        query: { auth_token: 'abc', page: '2' },
        params: { id: '1', password: 'pw' },
        list: [{ refreshToken: 'r' }, { safe: 'yes' }],
      }),
    ).toEqual({
      query: { auth_token: REDACTED, page: '2' },
      params: { id: '1', password: REDACTED },
      list: [{ refreshToken: REDACTED }, { safe: 'yes' }],
    });
  });

  it('redacts sensitive query parameters from URLs', () => {
    expect(
      sanitizeUrl('https://api.example.com/x?page=2&access_token=abc#frag'),
    ).toBe('https://api.example.com/x?page=2&access_token=[Filtered]#frag');
    expect(sanitizeUrl('https://api.example.com/x')).toBe(
      'https://api.example.com/x',
    );
  });

  it('does not recurse forever on circular objects', () => {
    const input: Record<string, unknown> = { ok: 'yes' };
    input.self = input;

    expect(sanitizeValue(input)).toEqual({ ok: 'yes', self: '[Circular]' });
  });
});
