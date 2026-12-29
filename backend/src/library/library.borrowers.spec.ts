import {
  ValidationPipe,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { JwtAuthGuard } from '@/auth/guard/jwt-auth.guard';
import type { LoggerService } from '@/logger/logger.service';
import type { NotificationService } from '@/notification/notification.service';
import { PrismaService } from '@/prisma/prisma.service';
import type { ProfileRedisService } from '@/redis/redis.service';
import { LibraryController } from './library.controller';
import { LibraryGuard } from './library.guard';
import { LibraryService } from './library.service';

type Actor = {
  userId: string;
  authId: string;
  role: 'Admin' | 'Teacher' | 'Student';
};

describe('GET /library/borrowers', () => {
  let app: INestApplication;
  const server = (): Server => app.getHttpServer() as Server;
  let currentActor: Actor | null = null;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      findMany: jest.Mock<
        Promise<unknown>,
        [{ where?: Record<string, unknown> }]
      >;
      count: jest.Mock;
    };
  };

  beforeAll(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findMany: jest.fn<
          Promise<unknown>,
          [{ where?: Record<string, unknown> }]
        >(),
        count: jest.fn(),
      },
    };
    const service = new LibraryService(
      prisma as unknown as PrismaService,
      { warn: jest.fn(), log: jest.fn() } as unknown as LoggerService,
      {
        notifyUsers: jest.fn(),
      } as unknown as NotificationService,
      { del: jest.fn() } as unknown as ProfileRedisService,
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [LibraryController],
      providers: [
        { provide: LibraryService, useValue: service },
        { provide: PrismaService, useValue: prisma },
        LibraryGuard,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          context.switchToHttp().getRequest<{ user?: Actor | null }>().user =
            currentActor;
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    currentActor = null;
    jest.clearAllMocks();
  });

  it('lets a librarian find students outside their sections and other teachers', async () => {
    currentActor = {
      userId: 'librarian-1',
      authId: 'lib-auth-1',
      role: 'Teacher',
    };
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      isLibrarian: true,
    });
    prisma.user.count.mockResolvedValue(2);
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'student-1',
        role: 'Student',
        details: { name: 'Faraway Student' },
        auth: { authId: 'student-auth-1' },
        section: {
          id: 'section-2',
          name: '2-COM-B',
          class: { name: '2' },
          academicYear: { label: '2027-28' },
        },
      },
      {
        id: 'teacher-1',
        role: 'Teacher',
        details: { name: 'Another Teacher' },
        auth: { authId: 'teacher-auth-1' },
        section: null,
      },
    ]);

    const res = await request(server())
      .get('/library/borrowers')
      .query({ search: 'teacher' })
      .expect(200);

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'librarian-1' },
      select: { role: true, isActive: true, isLibrarian: true },
    });
    const where = prisma.user.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({
      role: { in: ['Student', 'Teacher'] },
      isActive: true,
    });
    expect(where).not.toHaveProperty('sectionId');
    expect(res.body).toEqual({
      items: [
        {
          userId: 'student-1',
          authId: 'student-auth-1',
          name: 'Faraway Student',
          role: 'Student',
          section: {
            id: 'section-2',
            name: '2-COM-B',
            className: '2',
            academicYearLabel: '2027-28',
          },
        },
        {
          userId: 'teacher-1',
          authId: 'teacher-auth-1',
          name: 'Another Teacher',
          role: 'Teacher',
          section: null,
        },
      ],
      total: 2,
      page: 1,
      pageSize: 20,
      totalPages: 1,
    });
  });

  it('rejects Admin, a normal teacher and a student with 403', async () => {
    const deniedActors: Array<{ actor: Actor; row: object }> = [
      {
        actor: {
          userId: 'admin-1',
          authId: 'admin-auth-1',
          role: 'Admin',
        },
        row: { role: 'Admin', isActive: true, isLibrarian: false },
      },
      {
        actor: {
          userId: 'teacher-2',
          authId: 'teacher-auth-2',
          role: 'Teacher',
        },
        row: { role: 'Teacher', isActive: true, isLibrarian: false },
      },
      {
        actor: {
          userId: 'student-2',
          authId: 'student-auth-2',
          role: 'Student',
        },
        row: { role: 'Student', isActive: true, isLibrarian: false },
      },
    ];

    for (const { actor, row } of deniedActors) {
      currentActor = actor;
      prisma.user.findUnique.mockResolvedValue(row);
      await request(server()).get('/library/borrowers').expect(403);
    }

    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('rejects an invalid page number for a librarian', async () => {
    currentActor = {
      userId: 'librarian-1',
      authId: 'lib-auth-1',
      role: 'Teacher',
    };
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      isLibrarian: true,
    });

    await request(server())
      .get('/library/borrowers')
      .query({ page: 0 })
      .expect(400);
  });
});
