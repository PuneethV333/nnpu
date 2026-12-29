import {
  ValidationPipe,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { JwtAuthGuard } from '@/auth/guard/jwt-auth.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { LibraryAccessGuard } from './library-access.guard';
import { LibraryController } from './library.controller';
import { LibraryGuard } from './library.guard';
import { LibraryService } from './library.service';

type Actor = {
  userId: string;
  authId: string;
  role: 'Admin' | 'Teacher' | 'Student';
};

describe('Library access restrictions', () => {
  let app: INestApplication;
  const server = (): Server => app.getHttpServer() as Server;
  let currentActor: Actor | null = null;
  let prisma: { user: { findUnique: jest.Mock } };
  let service: {
    searchBooks: jest.Mock;
    getBook: jest.Mock;
    listMyLoans: jest.Mock;
    createReservation: jest.Mock;
    listMyReservations: jest.Mock;
    cancelReservation: jest.Mock;
    listMyFines: jest.Mock;
  };

  beforeAll(async () => {
    prisma = { user: { findUnique: jest.fn() } };
    service = {
      searchBooks: jest.fn().mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 20,
        totalPages: 0,
      }),
      getBook: jest.fn().mockResolvedValue({ id: 'book-1' }),
      listMyLoans: jest.fn().mockResolvedValue([]),
      createReservation: jest.fn().mockResolvedValue({ id: 'res-1' }),
      listMyReservations: jest.fn().mockResolvedValue([]),
      cancelReservation: jest.fn().mockResolvedValue({ id: 'res-1' }),
      listMyFines: jest.fn().mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 20,
        totalPages: 0,
        totalDue: 0,
      }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [LibraryController],
      providers: [
        { provide: LibraryService, useValue: service },
        { provide: PrismaService, useValue: prisma },
        LibraryGuard,
        LibraryAccessGuard,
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
    prisma.user.findUnique.mockReset();
  });

  it('rejects a non-librarian teacher on every catalogue and self-service route', async () => {
    currentActor = {
      userId: 'teacher-1',
      authId: 'teacher-auth-1',
      role: 'Teacher',
    };
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      isLibrarian: false,
    });

    await request(server()).get('/library/books').expect(403);
    await request(server()).get('/library/books/book-1').expect(403);
    await request(server()).get('/library/me/loans').expect(403);
    await request(server()).get('/library/me/reservations').expect(403);
    await request(server()).get('/library/me/fines').expect(403);
    await request(server())
      .post('/library/reservations')
      .send({ bookId: 'book-1' })
      .expect(403);
    await request(server()).delete('/library/reservations/res-1').expect(403);

    expect(service.searchBooks).not.toHaveBeenCalled();
    expect(service.getBook).not.toHaveBeenCalled();
    expect(service.listMyLoans).not.toHaveBeenCalled();
    expect(service.createReservation).not.toHaveBeenCalled();
    expect(service.listMyReservations).not.toHaveBeenCalled();
    expect(service.cancelReservation).not.toHaveBeenCalled();
    expect(service.listMyFines).not.toHaveBeenCalled();
  });

  it.each([
    { role: 'Student' as const, isLibrarian: false },
    { role: 'Admin' as const, isLibrarian: false },
    { role: 'Teacher' as const, isLibrarian: true },
  ])(
    'allows $role (isLibrarian=$isLibrarian) to browse the catalogue and use self-service routes',
    async ({ role, isLibrarian }) => {
      currentActor = {
        userId: `${role}-1`,
        authId: `${role}-auth-1`,
        role,
      };
      prisma.user.findUnique.mockResolvedValue({
        role,
        isActive: true,
        isLibrarian,
      });

      await request(server()).get('/library/books').expect(200);
      await request(server()).get('/library/books/book-1').expect(200);
      await request(server()).get('/library/me/loans').expect(200);
      await request(server()).get('/library/me/reservations').expect(200);
      await request(server()).get('/library/me/fines').expect(200);
      await request(server())
        .post('/library/reservations')
        .send({ bookId: 'book-1' })
        .expect(201);
      await request(server()).delete('/library/reservations/res-1').expect(200);
    },
  );
});
