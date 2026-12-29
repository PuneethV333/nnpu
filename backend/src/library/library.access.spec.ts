import {
  UnauthorizedException,
  ValidationPipe,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { JwtAuthGuard } from '@/auth/guard/jwt-auth.guard';
import { RolesGuard } from '@/auth/guard/roles.guard';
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

type Access = 'admin' | 'staff' | 'self';

type Endpoint = {
  name: string;
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  access: Access;
  body?: Record<string, unknown>;
  query?: Record<string, string | number>;
};

/**
 * Every controller route and which guard must allow it:
 * - `admin`: Admin only (librarian assignment + policy reads/writes)
 * - `staff`: Teacher with isLibrarian=true only (circulation desk/catalogue)
 * - `self`: Student, Admin and librarian Teacher (borrower catalogue/history)
 */
const ENDPOINTS: Endpoint[] = [
  {
    name: 'set librarian',
    method: 'patch',
    path: '/library/librarians/user-1',
    access: 'admin',
    body: { isLibrarian: true },
  },
  {
    name: 'list borrowers',
    method: 'get',
    path: '/library/borrowers',
    access: 'staff',
  },
  {
    name: 'list categories',
    method: 'get',
    path: '/library/categories',
    access: 'staff',
  },
  {
    name: 'get category',
    method: 'get',
    path: '/library/categories/category-1',
    access: 'staff',
  },
  {
    name: 'create category',
    method: 'post',
    path: '/library/categories',
    access: 'staff',
    body: { name: 'Science' },
  },
  {
    name: 'update category',
    method: 'patch',
    path: '/library/categories/category-1',
    access: 'staff',
    body: { name: 'Physics' },
  },
  {
    name: 'delete category',
    method: 'delete',
    path: '/library/categories/category-1',
    access: 'staff',
  },
  {
    name: 'search books',
    method: 'get',
    path: '/library/books',
    access: 'self',
    query: { search: 'physics' },
  },
  {
    name: 'create book',
    method: 'post',
    path: '/library/books',
    access: 'staff',
    body: { title: 'A Book', authors: ['An Author'] },
  },
  {
    name: 'get book',
    method: 'get',
    path: '/library/books/book-1',
    access: 'self',
  },
  {
    name: 'update book',
    method: 'patch',
    path: '/library/books/book-1',
    access: 'staff',
    body: { title: 'Updated Book' },
  },
  {
    name: 'delete book',
    method: 'delete',
    path: '/library/books/book-1',
    access: 'staff',
  },
  {
    name: 'list copies',
    method: 'get',
    path: '/library/books/book-1/copies',
    access: 'staff',
  },
  {
    name: 'create copy',
    method: 'post',
    path: '/library/books/book-1/copies',
    access: 'staff',
    body: { accessionNumber: 'ACC-001' },
  },
  {
    name: 'update copy',
    method: 'patch',
    path: '/library/books/book-1/copies/copy-1',
    access: 'staff',
    body: { status: 'Available' },
  },
  {
    name: 'delete copy',
    method: 'delete',
    path: '/library/books/book-1/copies/copy-1',
    access: 'staff',
  },
  {
    name: 'list policies',
    method: 'get',
    path: '/library/policies',
    access: 'admin',
  },
  {
    name: 'get policy',
    method: 'get',
    path: '/library/policies/policy-1',
    access: 'admin',
  },
  {
    name: 'create policy',
    method: 'post',
    path: '/library/policies',
    access: 'admin',
    body: { role: 'Student', maxBooks: 3, loanDays: 14 },
  },
  {
    name: 'update policy',
    method: 'patch',
    path: '/library/policies/policy-1',
    access: 'admin',
    body: { maxBooks: 4 },
  },
  {
    name: 'delete policy',
    method: 'delete',
    path: '/library/policies/policy-1',
    access: 'admin',
  },
  {
    name: 'issue loan',
    method: 'post',
    path: '/library/loans',
    access: 'staff',
    body: { accessionNumber: 'ACC-001', borrowerId: 'student-1' },
  },
  {
    name: 'list loans',
    method: 'get',
    path: '/library/loans',
    access: 'staff',
  },
  {
    name: 'return loan',
    method: 'post',
    path: '/library/loans/loan-1/return',
    access: 'staff',
    body: {},
  },
  {
    name: 'renew loan',
    method: 'post',
    path: '/library/loans/loan-1/renew',
    access: 'staff',
  },
  {
    name: 'mark loan lost',
    method: 'post',
    path: '/library/loans/loan-1/lost',
    access: 'staff',
    body: {},
  },
  {
    name: 'list my loans',
    method: 'get',
    path: '/library/me/loans',
    access: 'self',
  },
  {
    name: 'create reservation',
    method: 'post',
    path: '/library/reservations',
    access: 'self',
    body: { bookId: 'book-1' },
  },
  {
    name: 'list my reservations',
    method: 'get',
    path: '/library/me/reservations',
    access: 'self',
  },
  {
    name: 'cancel my reservation',
    method: 'delete',
    path: '/library/reservations/res-1',
    access: 'self',
  },
  {
    name: 'list fines',
    method: 'get',
    path: '/library/fines',
    access: 'staff',
  },
  {
    name: 'list my fines',
    method: 'get',
    path: '/library/me/fines',
    access: 'self',
  },
  {
    name: 'pay fine',
    method: 'post',
    path: '/library/fines/fine-1/pay',
    access: 'staff',
    body: { note: 'cash' },
  },
  {
    name: 'waive fine',
    method: 'post',
    path: '/library/fines/fine-1/waive',
    access: 'staff',
    body: { note: 'Approved' },
  },
];

const SERVICE_METHODS = [
  'setLibrarian',
  'listBorrowers',
  'listCategories',
  'getCategory',
  'createCategory',
  'updateCategory',
  'deleteCategory',
  'searchBooks',
  'createBook',
  'getBook',
  'updateBook',
  'deleteBook',
  'listCopies',
  'createCopy',
  'updateCopy',
  'deleteCopy',
  'listPolicies',
  'getPolicy',
  'createPolicy',
  'updatePolicy',
  'deletePolicy',
  'issueLoan',
  'listLoans',
  'returnLoan',
  'renewLoan',
  'markLoanLost',
  'listMyLoans',
  'createReservation',
  'listMyReservations',
  'cancelReservation',
  'listFines',
  'listMyFines',
  'payFine',
  'waiveFine',
] as const;

type ServiceMethod = (typeof SERVICE_METHODS)[number];
type ServiceMocks = Record<ServiceMethod, jest.Mock>;

const makeRequest = (endpoint: Endpoint) => {
  const agent = request(serverHolder.server());
  switch (endpoint.method) {
    case 'get': {
      let req = agent.get(endpoint.path);
      if (endpoint.query) req = req.query(endpoint.query);
      return req;
    }
    case 'post':
      return agent.post(endpoint.path).send(endpoint.body ?? {});
    case 'patch':
      return agent.patch(endpoint.path).send(endpoint.body ?? {});
    case 'delete':
      return agent.delete(endpoint.path);
  }
};

const serverHolder: { server: () => Server } = {
  server: () => {
    throw new Error('server not initialised');
  },
};

describe('Library access restrictions', () => {
  let app: INestApplication;
  let currentActor: Actor | null = null;
  let prisma: { user: { findUnique: jest.Mock } };
  let service: ServiceMocks;

  beforeAll(async () => {
    prisma = { user: { findUnique: jest.fn() } };
    service = Object.fromEntries(
      SERVICE_METHODS.map((method) => [
        method,
        jest.fn().mockResolvedValue({ id: 'ok' }),
      ]),
    ) as ServiceMocks;

    const moduleRef = await Test.createTestingModule({
      controllers: [LibraryController],
      providers: [
        { provide: LibraryService, useValue: service },
        { provide: PrismaService, useValue: prisma },
        { provide: Reflector, useValue: new Reflector() },
        RolesGuard,
        LibraryGuard,
        LibraryAccessGuard,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          if (!currentActor) {
            throw new UnauthorizedException('Missing auth token');
          }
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
    serverHolder.server = () => app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    currentActor = null;
    jest.clearAllMocks();
    prisma.user.findUnique.mockReset();
  });

  const setActor = (
    actor: Actor | null,
    row?: { role: Actor['role']; isActive: boolean; isLibrarian: boolean },
  ) => {
    currentActor = actor;
    if (row) prisma.user.findUnique.mockResolvedValue(row);
  };

  const assertEndpointAccess = async (
    actor: Actor | null,
    row:
      | { role: Actor['role']; isActive: boolean; isLibrarian: boolean }
      | undefined,
    allows: (endpoint: Endpoint) => boolean,
  ) => {
    setActor(actor, row);

    for (const endpoint of ENDPOINTS) {
      for (const mock of Object.values(service)) mock.mockClear();

      const req = makeRequest(endpoint);
      const allowed = actor !== null && allows(endpoint);
      const expected =
        actor === null
          ? 401
          : allowed
            ? endpoint.method === 'post'
              ? 201
              : 200
            : 403;
      const response = await req;

      expect({
        endpoint: endpoint.name,
        status: response.status,
      }).toEqual({ endpoint: endpoint.name, status: expected });

      const called = Object.values(service).some(
        (mock) => mock.mock.calls.length > 0,
      );
      expect(called).toBe(allowed);
    }
  };

  it('Admin: policies and librarian assignment only; no desk routes', async () => {
    await assertEndpointAccess(
      { userId: 'admin-1', authId: 'admin-auth', role: 'Admin' },
      { role: 'Admin', isActive: true, isLibrarian: false },
      (endpoint) => endpoint.access === 'admin' || endpoint.access === 'self',
    );
  });

  it('librarian teacher: desk and self-service, no Admin policy/assignment routes', async () => {
    await assertEndpointAccess(
      { userId: 'librarian-1', authId: 'lib-auth', role: 'Teacher' },
      { role: 'Teacher', isActive: true, isLibrarian: true },
      (endpoint) => endpoint.access === 'staff' || endpoint.access === 'self',
    );
  });

  it('normal teacher: denied on every library route', async () => {
    await assertEndpointAccess(
      { userId: 'teacher-1', authId: 'teacher-auth', role: 'Teacher' },
      { role: 'Teacher', isActive: true, isLibrarian: false },
      () => false,
    );
  });

  it('student: self-service routes only', async () => {
    await assertEndpointAccess(
      { userId: 'student-1', authId: 'student-auth', role: 'Student' },
      { role: 'Student', isActive: true, isLibrarian: false },
      (endpoint) => endpoint.access === 'self',
    );
  });

  it('logged out: every library route returns 401', async () => {
    await assertEndpointAccess(null, undefined, () => false);
  });

  it('blocks a librarian immediately after isLibrarian is revoked, without a new token', async () => {
    const actor: Actor = {
      userId: 'librarian-1',
      authId: 'lib-auth',
      role: 'Teacher',
    };
    setActor(actor, {
      role: 'Teacher',
      isActive: true,
      isLibrarian: true,
    });
    await request(serverHolder.server()).get('/library/borrowers').expect(200);

    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      isLibrarian: false,
    });
    await request(serverHolder.server()).get('/library/borrowers').expect(403);
  });

  it('rejects a deactivated librarian even while the JWT is still valid', async () => {
    setActor(
      { userId: 'librarian-1', authId: 'lib-auth', role: 'Teacher' },
      { role: 'Teacher', isActive: false, isLibrarian: true },
    );
    await request(serverHolder.server()).get('/library/borrowers').expect(403);
  });
});
