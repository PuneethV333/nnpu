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
import { InventoryController } from './inventory.controller';
import { InventoryGuard } from './inventory.guard';
import { InventoryInChargeGuard } from './inventory-in-charge.guard';
import { InventoryService } from './inventory.service';

type Actor = {
  userId: string;
  authId: string;
  role: 'Admin' | 'Teacher' | 'Student';
};

type Access = 'admin' | 'inventory' | 'in-charge' | 'teacher-admin' | 'student';

type Endpoint = {
  name: string;
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  access: Access;
  body?: Record<string, unknown>;
};

const requestId = 'c0ffee00-0000-4000-8000-000000000001';

const ENDPOINTS: Endpoint[] = [
  {
    name: 'set accountant',
    method: 'patch',
    path: '/inventory/accountants/user-1',
    access: 'admin',
    body: { isAccountant: true },
  },
  {
    name: 'set location in-charge',
    method: 'patch',
    path: '/inventory/locations/location-1/in-charge',
    access: 'admin',
    body: { inChargeId: 'teacher-1' },
  },
  {
    name: 'list my labs',
    method: 'get',
    path: '/inventory/my-labs',
    access: 'in-charge',
  },
  {
    name: 'list my write-off requests',
    method: 'get',
    path: '/inventory/my-labs/requests',
    access: 'in-charge',
  },
  {
    name: 'create write-off request',
    method: 'post',
    path: '/inventory/write-off-requests',
    access: 'in-charge',
    body: {
      locationId: 'location-1',
      itemId: 'item-1',
      quantity: 1,
      reason: 'Broken',
      requestId,
    },
  },
  {
    name: 'list staff',
    method: 'get',
    path: '/inventory/staff',
    access: 'inventory',
  },
  {
    name: 'list locations',
    method: 'get',
    path: '/inventory/locations',
    access: 'inventory',
  },
  {
    name: 'create location',
    method: 'post',
    path: '/inventory/locations',
    access: 'inventory',
    body: { name: 'Seminar Hall', type: 'Other' },
  },
  {
    name: 'get location',
    method: 'get',
    path: '/inventory/locations/location-1',
    access: 'inventory',
  },
  {
    name: 'update location',
    method: 'patch',
    path: '/inventory/locations/location-1',
    access: 'inventory',
    body: { name: 'Seminar Hall 2' },
  },
  {
    name: 'deactivate location',
    method: 'patch',
    path: '/inventory/locations/location-1/deactivate',
    access: 'inventory',
  },
  {
    name: 'reactivate location',
    method: 'patch',
    path: '/inventory/locations/location-1/reactivate',
    access: 'inventory',
  },
  {
    name: 'place in location',
    method: 'post',
    path: '/inventory/locations/location-1/place',
    access: 'inventory',
    body: { itemId: 'item-1', quantity: 1, requestId },
  },
  {
    name: 'send back from location',
    method: 'post',
    path: '/inventory/locations/location-1/send-back',
    access: 'inventory',
    body: { itemId: 'item-1', quantity: 1, requestId },
  },
  {
    name: 'move from location',
    method: 'post',
    path: '/inventory/locations/location-1/move',
    access: 'inventory',
    body: {
      itemId: 'item-1',
      quantity: 1,
      toLocationId: 'location-2',
      requestId,
    },
  },
  {
    name: 'write off from location',
    method: 'post',
    path: '/inventory/locations/location-1/write-off',
    access: 'inventory',
    body: {
      itemId: 'item-1',
      quantity: 1,
      note: 'Broken',
      requestId,
    },
  },
  {
    name: 'list write-off requests',
    method: 'get',
    path: '/inventory/write-off-requests',
    access: 'inventory',
  },
  {
    name: 'approve write-off request',
    method: 'post',
    path: '/inventory/write-off-requests/request-1/approve',
    access: 'inventory',
    body: {},
  },
  {
    name: 'reject write-off request',
    method: 'post',
    path: '/inventory/write-off-requests/request-1/reject',
    access: 'inventory',
    body: { note: 'Not broken' },
  },
  {
    name: 'add fine to write-off request',
    method: 'post',
    path: '/inventory/write-off-requests/request-1/fine',
    access: 'inventory',
    body: { studentId: 'student-1', amount: 100 },
  },
  {
    name: 'list fines',
    method: 'get',
    path: '/inventory/fines',
    access: 'inventory',
  },
  {
    name: 'pay fine',
    method: 'post',
    path: '/inventory/fines/fine-1/pay',
    access: 'inventory',
    body: {},
  },
  {
    name: 'waive fine',
    method: 'post',
    path: '/inventory/fines/fine-1/waive',
    access: 'inventory',
    body: { note: 'Hardship' },
  },
  {
    name: 'list my fines',
    method: 'get',
    path: '/inventory/my-fines',
    access: 'student',
  },
  {
    name: 'search students',
    method: 'get',
    path: '/inventory/students',
    access: 'teacher-admin',
  },
  {
    name: 'list categories',
    method: 'get',
    path: '/inventory/categories',
    access: 'inventory',
  },
  {
    name: 'create category',
    method: 'post',
    path: '/inventory/categories',
    access: 'inventory',
    body: { name: 'Lab' },
  },
  {
    name: 'update category',
    method: 'patch',
    path: '/inventory/categories/category-1',
    access: 'inventory',
    body: { name: 'Science lab' },
  },
  {
    name: 'delete category',
    method: 'delete',
    path: '/inventory/categories/category-1',
    access: 'inventory',
  },
  {
    name: 'list items',
    method: 'get',
    path: '/inventory/items',
    access: 'inventory',
  },
  {
    name: 'create item',
    method: 'post',
    path: '/inventory/items',
    access: 'inventory',
    body: { name: 'Marker', unit: 'piece', reorderLevel: 2 },
  },
  {
    name: 'get item',
    method: 'get',
    path: '/inventory/items/item-1',
    access: 'inventory',
  },
  {
    name: 'update item',
    method: 'patch',
    path: '/inventory/items/item-1',
    access: 'inventory',
    body: { reorderLevel: 3 },
  },
  {
    name: 'deactivate item',
    method: 'patch',
    path: '/inventory/items/item-1/deactivate',
    access: 'inventory',
  },
  {
    name: 'reactivate item',
    method: 'patch',
    path: '/inventory/items/item-1/reactivate',
    access: 'inventory',
  },
  {
    name: 'purchase',
    method: 'post',
    path: '/inventory/transactions/purchase',
    access: 'inventory',
    body: { itemId: 'item-1', quantity: 2, requestId },
  },
  {
    name: 'issue',
    method: 'post',
    path: '/inventory/transactions/issue',
    access: 'inventory',
    body: {
      itemId: 'item-1',
      quantity: 1,
      issuedToId: 'user-1',
      requestId,
    },
  },
  {
    name: 'return',
    method: 'post',
    path: '/inventory/transactions/return',
    access: 'inventory',
    body: { issueId: 'issue-1', quantity: 1, requestId },
  },
  {
    name: 'write off',
    method: 'post',
    path: '/inventory/transactions/write-off',
    access: 'inventory',
    body: {
      itemId: 'item-1',
      quantity: 1,
      note: 'Broken',
      requestId,
    },
  },
  {
    name: 'adjust',
    method: 'post',
    path: '/inventory/transactions/adjust',
    access: 'inventory',
    body: {
      itemId: 'item-1',
      quantity: 5,
      note: 'Opening stock',
      requestId,
    },
  },
  {
    name: 'list transactions',
    method: 'get',
    path: '/inventory/transactions',
    access: 'inventory',
  },
  {
    name: 'outstanding issues',
    method: 'get',
    path: '/inventory/outstanding',
    access: 'inventory',
  },
  {
    name: 'summary',
    method: 'get',
    path: '/inventory/summary',
    access: 'inventory',
  },
];

const SERVICE_METHODS = [
  'setAccountant',
  'setLocationInCharge',
  'listMyLabs',
  'listMyWriteOffRequests',
  'createWriteOffRequest',
  'listWriteOffRequests',
  'approveWriteOffRequest',
  'rejectWriteOffRequest',
  'searchStudents',
  'addFineToWriteOffRequest',
  'listFines',
  'listMyFines',
  'payFine',
  'waiveFine',
  'listStaff',
  'listLocations',
  'createLocation',
  'getLocation',
  'updateLocation',
  'deactivateLocation',
  'reactivateLocation',
  'placeInLocation',
  'sendBackToStore',
  'moveFromLocation',
  'writeOffFromLocation',
  'listCategories',
  'createCategory',
  'updateCategory',
  'deleteCategory',
  'listItems',
  'createItem',
  'getItem',
  'updateItem',
  'deactivateItem',
  'reactivateItem',
  'purchase',
  'issue',
  'returnTransaction',
  'writeOff',
  'adjust',
  'listTransactions',
  'listOutstanding',
  'summary',
] as const;

type ServiceMethod = (typeof SERVICE_METHODS)[number];
type ServiceMocks = Record<ServiceMethod, jest.Mock>;

const makeRequest = (endpoint: Endpoint) => {
  const agent = request(serverHolder.server());
  switch (endpoint.method) {
    case 'get':
      return agent.get(endpoint.path);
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

describe('Inventory access restrictions', () => {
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
      controllers: [InventoryController],
      providers: [
        { provide: InventoryService, useValue: service },
        { provide: PrismaService, useValue: prisma },
        { provide: Reflector, useValue: new Reflector() },
        RolesGuard,
        InventoryGuard,
        InventoryInChargeGuard,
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

  type AccessRow = {
    role: Actor['role'];
    isActive: boolean;
    isAccountant: boolean;
    inventoryRooms?: Array<{ id: string }>;
  };

  const setActor = (actor: Actor | null, row?: AccessRow) => {
    currentActor = actor;
    if (row) {
      prisma.user.findUnique.mockResolvedValue({
        inventoryRooms: [],
        ...row,
      });
    }
  };

  const assertEndpointAccess = async (
    actor: Actor | null,
    row: AccessRow | undefined,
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

  it('Admin: every inventory route, including accountant and in-charge assignment, but not teacher lab or student routes', async () => {
    await assertEndpointAccess(
      { userId: 'admin-1', authId: 'admin-auth', role: 'Admin' },
      { role: 'Admin', isActive: true, isAccountant: false },
      (endpoint) =>
        endpoint.access === 'admin' ||
        endpoint.access === 'inventory' ||
        endpoint.access === 'teacher-admin',
    );
  });

  it('accountant teacher: inventory and teacher-admin lookup routes, not Admin-only or in-charge routes', async () => {
    await assertEndpointAccess(
      { userId: 'teacher-1', authId: 'teacher-auth', role: 'Teacher' },
      { role: 'Teacher', isActive: true, isAccountant: true },
      (endpoint) =>
        endpoint.access === 'inventory' || endpoint.access === 'teacher-admin',
    );
  });

  it('in-charge teacher: in-charge routes and teacher-admin lookups', async () => {
    await assertEndpointAccess(
      { userId: 'teacher-1', authId: 'teacher-auth', role: 'Teacher' },
      {
        role: 'Teacher',
        isActive: true,
        isAccountant: false,
        inventoryRooms: [{ id: 'location-1' }],
      },
      (endpoint) =>
        endpoint.access === 'in-charge' || endpoint.access === 'teacher-admin',
    );
  });

  it('accountant who is also in-charge: inventory, in-charge and teacher-admin lookup routes, not Admin-only', async () => {
    await assertEndpointAccess(
      { userId: 'teacher-1', authId: 'teacher-auth', role: 'Teacher' },
      {
        role: 'Teacher',
        isActive: true,
        isAccountant: true,
        inventoryRooms: [{ id: 'location-1' }],
      },
      (endpoint) =>
        endpoint.access === 'inventory' ||
        endpoint.access === 'in-charge' ||
        endpoint.access === 'teacher-admin',
    );
  });

  it('normal teacher: only the teacher-admin student lookup', async () => {
    await assertEndpointAccess(
      { userId: 'teacher-1', authId: 'teacher-auth', role: 'Teacher' },
      { role: 'Teacher', isActive: true, isAccountant: false },
      (endpoint) => endpoint.access === 'teacher-admin',
    );
  });

  it('student: only the own-fines route, denied on every staff room route', async () => {
    await assertEndpointAccess(
      { userId: 'student-1', authId: 'student-auth', role: 'Student' },
      { role: 'Student', isActive: true, isAccountant: false },
      (endpoint) => endpoint.access === 'student',
    );
  });

  it('logged out: every inventory route returns 401', async () => {
    await assertEndpointAccess(null, undefined, () => false);
  });

  it('blocks an accountant immediately after revocation, without a new token', async () => {
    const actor: Actor = {
      userId: 'teacher-1',
      authId: 'teacher-auth',
      role: 'Teacher',
    };
    setActor(actor, {
      role: 'Teacher',
      isActive: true,
      isAccountant: true,
    });
    await request(serverHolder.server()).get('/inventory/items').expect(200);

    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      isAccountant: false,
      inventoryRooms: [],
    });
    await request(serverHolder.server()).get('/inventory/items').expect(403);
  });

  it('rejects a deactivated accountant even while the JWT is still valid', async () => {
    setActor(
      { userId: 'teacher-1', authId: 'teacher-auth', role: 'Teacher' },
      { role: 'Teacher', isActive: false, isAccountant: true },
    );
    await request(serverHolder.server()).get('/inventory/items').expect(403);
  });

  it('blocks an in-charge immediately after the room assignment is removed', async () => {
    const actor: Actor = {
      userId: 'teacher-1',
      authId: 'teacher-auth',
      role: 'Teacher',
    };
    setActor(actor, {
      role: 'Teacher',
      isActive: true,
      isAccountant: false,
      inventoryRooms: [{ id: 'location-1' }],
    });
    await request(serverHolder.server()).get('/inventory/my-labs').expect(200);

    setActor(actor, {
      role: 'Teacher',
      isActive: true,
      isAccountant: false,
      inventoryRooms: [],
    });
    await request(serverHolder.server()).get('/inventory/my-labs').expect(403);
    await request(serverHolder.server())
      .post('/inventory/write-off-requests')
      .send({
        locationId: 'location-1',
        itemId: 'item-1',
        quantity: 1,
        reason: 'Broken',
        requestId,
      })
      .expect(403);
  });

  it('rejects a deactivated in-charge even while the JWT is still valid', async () => {
    setActor(
      { userId: 'teacher-1', authId: 'teacher-auth', role: 'Teacher' },
      {
        role: 'Teacher',
        isActive: false,
        isAccountant: false,
        inventoryRooms: [{ id: 'location-1' }],
      },
    );
    await request(serverHolder.server()).get('/inventory/my-labs').expect(403);
  });
});
