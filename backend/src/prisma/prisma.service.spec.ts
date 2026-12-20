import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaService } from './prisma.service';

jest.mock('@prisma/adapter-pg', () => ({
  PrismaPg: jest.fn(),
}));

jest.mock('@/generated/prisma', () => ({
  PrismaClient: class {
    $connect = jest.fn();
    $disconnect = jest.fn();
  },
}));

const MockedPrismaPg = PrismaPg as unknown as jest.Mock;

describe('PrismaService', () => {
  const configWith = (values: Record<string, unknown>) =>
    ({
      get: jest.fn((key: string) => values[key]),
    }) as unknown as ConfigService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('passes DATABASE_URL and a pool size of 5 by default to PrismaPg', () => {
    new PrismaService(
      configWith({
        DATABASE_URL: 'postgresql://user:pass@pooled.example.com:5432/nnpu',
      }),
    );

    expect(MockedPrismaPg).toHaveBeenCalledWith({
      connectionString: 'postgresql://user:pass@pooled.example.com:5432/nnpu',
      max: 5,
    });
  });

  it('passes DB_POOL_MAX to PrismaPg when configured', () => {
    new PrismaService(
      configWith({
        DATABASE_URL: 'postgresql://user:pass@pooled.example.com:5432/nnpu',
        DB_POOL_MAX: '12',
      }),
    );

    expect(MockedPrismaPg).toHaveBeenCalledWith({
      connectionString: 'postgresql://user:pass@pooled.example.com:5432/nnpu',
      max: 12,
    });
  });
});
