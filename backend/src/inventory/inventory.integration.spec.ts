import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import {
  InventoryTransactionType,
  NotificationType,
  PrismaClient,
  type Role,
} from '@/generated/prisma';
import type { LoggerService } from '@/logger/logger.service';
import type { NotificationService } from '@/notification/notification.service';
import type { PrismaService } from '@/prisma/prisma.service';
import type { ProfileRedisService } from '@/redis/redis.service';
import { inventoryToday } from './inventory-date.util';
import { InventoryService } from './inventory.service';

/**
 * Real-PostgreSQL integration coverage for inventory concurrency and
 * idempotency. Opt-in, like the library integration spec:
 *
 *   INVENTORY_TEST_DATABASE_URL=postgresql://nnpu:nnpu@127.0.0.1:55433/nnpu_inventory_scratch?schema=public \
 *     npx jest src/inventory/inventory.integration.spec.ts --runInBand
 *
 * It truncates tables, so it refuses a non-local host.
 */
const TEST_DATABASE_URL = process.env['INVENTORY_TEST_DATABASE_URL'];
const describeWithDatabase = TEST_DATABASE_URL ? describe : describe.skip;

const reqId = () => randomUUID();

describeWithDatabase('InventoryService against PostgreSQL', () => {
  let pool: Pool;
  let prisma: PrismaClient;
  let service: InventoryService;
  let notifications: { notifyUsers: jest.Mock<Promise<void>, unknown[]> };
  let logger: { warn: jest.Mock; log: jest.Mock; error: jest.Mock };
  let profileRedis: { del: jest.Mock };
  let userSequence = 0;
  let admin: { id: string; authId: string; name: string };

  beforeAll(async () => {
    if (!TEST_DATABASE_URL) {
      throw new Error('INVENTORY_TEST_DATABASE_URL is required');
    }
    const parsed = new URL(TEST_DATABASE_URL);
    if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)) {
      throw new Error(
        `INVENTORY_TEST_DATABASE_URL must point to a local test database, got ${parsed.hostname}`,
      );
    }

    pool = new Pool({ connectionString: TEST_DATABASE_URL });
    prisma = new PrismaClient({
      adapter: new PrismaPg(pool, { disposeExternalPool: true }),
    });
    await prisma.$connect();

    notifications = {
      notifyUsers: jest.fn() as jest.Mock<Promise<void>, unknown[]>,
    };
    logger = {
      warn: jest.fn(),
      log: jest.fn(),
      error: jest.fn(),
    };
    profileRedis = { del: jest.fn() };

    service = new InventoryService(
      prisma as unknown as PrismaService,
      logger as unknown as LoggerService,
      notifications as unknown as NotificationService,
      profileRedis as unknown as ProfileRedisService,
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    userSequence = 0;
    notifications.notifyUsers.mockReset();
    notifications.notifyUsers.mockResolvedValue(undefined);
    logger.warn.mockReset();
    logger.log.mockReset();
    logger.error.mockReset();
    profileRedis.del.mockReset();

    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "InventoryTransaction", "InventoryItem", "InventoryCategory", "Notification", "DeviceToken", "Auth", "PersonalDetails", "User" CASCADE',
    );
    admin = await seedUser({ role: 'Admin', name: 'Admin User' });
  });

  async function seedUser(
    options: {
      role?: Role;
      name?: string;
      isActive?: boolean;
      isAccountant?: boolean;
    } = {},
  ): Promise<{ id: string; authId: string; name: string }> {
    const sequence = ++userSequence;
    const id = `inventory-it-user-${sequence}`;
    const authId = `inventory-it-auth-${sequence}`;
    const name = options.name ?? `Test User ${sequence}`;
    await prisma.user.create({
      data: {
        id,
        role: options.role ?? 'Teacher',
        isActive: options.isActive ?? true,
        isAccountant: options.isAccountant ?? false,
        details: { create: { name, email: `${id}@example.test` } },
        auth: {
          create: { authId, password: 'not-used-in-inventory-tests' },
        },
      },
    });
    return { id, authId, name };
  }

  async function createItem(
    options: {
      name?: string;
      reorderLevel?: number;
      isReturnable?: boolean;
    } = {},
  ) {
    return service.createItem({
      name: options.name ?? `Item ${randomUUID()}`,
      unit: 'piece',
      reorderLevel: options.reorderLevel ?? 0,
      isReturnable: options.isReturnable ?? false,
      location: 'Store room',
    });
  }

  async function addStock(itemId: string, quantity: number) {
    return service.adjust(
      {
        itemId,
        quantity,
        note: 'Opening stock',
        requestId: reqId(),
      },
      admin.authId,
    );
  }

  const issueToPlace = (
    itemId: string,
    quantity: number,
    requestId = reqId(),
  ) =>
    service.issue(
      {
        itemId,
        quantity,
        issuedToPlace: 'Physics lab',
        requestId,
      },
      admin.authId,
    );

  it('allows only one of two simultaneous issues of the last unit', async () => {
    const item = await createItem({ reorderLevel: 0 });
    await addStock(item.id, 1);

    const results = await Promise.allSettled([
      issueToPlace(item.id, 1),
      issueToPlace(item.id, 1),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictException);

    const stored = await service.getItem(item.id);
    expect(stored.quantity).toBe(0);
    const issueRows = await prisma.inventoryTransaction.findMany({
      where: { itemId: item.id, type: 'Issue' },
    });
    expect(issueRows).toHaveLength(1);
    expect(issueRows[0]?.delta).toBe(-1);
  });

  it('returns the same row and changes stock once for concurrent duplicate issue requestIds', async () => {
    const item = await createItem();
    await addStock(item.id, 1);
    notifications.notifyUsers.mockClear();
    const requestId = reqId();

    const [first, second] = await Promise.all([
      issueToPlace(item.id, 1, requestId),
      issueToPlace(item.id, 1, requestId),
    ]);

    expect(first.id).toBe(second.id);
    expect(first.type).toBe(InventoryTransactionType.Issue);
    expect((await service.getItem(item.id)).quantity).toBe(0);

    const rows = await prisma.inventoryTransaction.findMany({
      where: { requestId },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.delta).toBe(-1);
    expect(
      notifications.notifyUsers.mock.calls.filter(
        (call) => call[1] === NotificationType.InventoryLowStock,
      ),
    ).toHaveLength(1);
  });

  it('rejects over-return and concurrent returns against the same issue', async () => {
    const item = await createItem({ isReturnable: true });
    await addStock(item.id, 2);
    const issue = await issueToPlace(item.id, 2);

    const results = await Promise.allSettled([
      service.returnTransaction(
        { issueId: issue.id, quantity: 2, requestId: reqId() },
        admin.authId,
      ),
      service.returnTransaction(
        { issueId: issue.id, quantity: 2, requestId: reqId() },
        admin.authId,
      ),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect(rejected).toBeDefined();
    expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );

    expect((await service.getItem(item.id)).quantity).toBe(2);
    const savedIssue = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: issue.id },
    });
    expect(savedIssue.returnedQuantity).toBe(2);

    await expect(
      service.returnTransaction(
        { issueId: issue.id, quantity: 1, requestId: reqId() },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect((await service.getItem(item.id)).quantity).toBe(2);
  });

  it('returns the same row and restores stock once for concurrent duplicate full returns', async () => {
    const item = await createItem({ isReturnable: true });
    await addStock(item.id, 1);
    const issue = await issueToPlace(item.id, 1);
    expect((await service.getItem(item.id)).quantity).toBe(0);
    const requestId = reqId();

    const [first, second] = await Promise.all([
      service.returnTransaction(
        { issueId: issue.id, quantity: 1, requestId },
        admin.authId,
      ),
      service.returnTransaction(
        { issueId: issue.id, quantity: 1, requestId },
        admin.authId,
      ),
    ]);

    expect(first.id).toBe(second.id);
    expect(first.type).toBe(InventoryTransactionType.Return);
    expect((await service.getItem(item.id)).quantity).toBe(1);
    const savedIssue = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: issue.id },
    });
    expect(savedIssue.returnedQuantity).toBe(1);
    const returnRows = await prisma.inventoryTransaction.findMany({
      where: { requestId },
    });
    expect(returnRows).toHaveLength(1);
    expect(returnRows[0]?.delta).toBe(1);
  });

  it('is idempotent by requestId for every transaction type', async () => {
    const consumable = await createItem({
      reorderLevel: 0,
      isReturnable: true,
    });
    const purchaseId = reqId();
    const purchase1 = await service.purchase(
      {
        itemId: consumable.id,
        quantity: 3,
        unitCost: 10,
        requestId: purchaseId,
      },
      admin.authId,
    );
    const purchase2 = await service.purchase(
      {
        itemId: consumable.id,
        quantity: 3,
        unitCost: 99,
        requestId: purchaseId,
      },
      admin.authId,
    );
    expect(purchase2.id).toBe(purchase1.id);
    expect((await service.getItem(consumable.id)).quantity).toBe(3);

    const adjustId = reqId();
    const adjust1 = await service.adjust(
      {
        itemId: consumable.id,
        quantity: 5,
        note: 'Opening stock',
        requestId: adjustId,
      },
      admin.authId,
    );
    const adjust2 = await service.adjust(
      {
        itemId: consumable.id,
        quantity: 5,
        note: 'Retry',
        requestId: adjustId,
      },
      admin.authId,
    );
    expect(adjust2.id).toBe(adjust1.id);
    expect((await service.getItem(consumable.id)).quantity).toBe(8);

    const issueId = reqId();
    const issue1 = await issueToPlace(consumable.id, 2, issueId);
    const issue2 = await issueToPlace(consumable.id, 2, issueId);
    expect(issue2.id).toBe(issue1.id);
    expect((await service.getItem(consumable.id)).quantity).toBe(6);

    const returnId = reqId();
    const return1 = await service.returnTransaction(
      { issueId: issue1.id, quantity: 1, requestId: returnId },
      admin.authId,
    );
    const return2 = await service.returnTransaction(
      { issueId: issue1.id, quantity: 1, requestId: returnId },
      admin.authId,
    );
    expect(return2.id).toBe(return1.id);
    expect((await service.getItem(consumable.id)).quantity).toBe(7);

    const writeOffId = reqId();
    const writeOff1 = await service.writeOff(
      {
        itemId: consumable.id,
        quantity: 1,
        note: 'Broken',
        requestId: writeOffId,
      },
      admin.authId,
    );
    const writeOff2 = await service.writeOff(
      {
        itemId: consumable.id,
        quantity: 1,
        note: 'Broken',
        requestId: writeOffId,
      },
      admin.authId,
    );
    expect(writeOff2.id).toBe(writeOff1.id);
    expect((await service.getItem(consumable.id)).quantity).toBe(6);
  });

  it('notifies active admins and accountant teachers once when stock crosses the reorder level', async () => {
    const accountant = await seedUser({
      role: 'Teacher',
      isAccountant: true,
      name: 'Accountant',
    });
    const ordinaryTeacher = await seedUser({
      role: 'Teacher',
      isAccountant: false,
    });
    const inactiveAccountant = await seedUser({
      role: 'Teacher',
      isAccountant: true,
      isActive: false,
    });
    await seedUser({ role: 'Student' });

    const item = await createItem({ reorderLevel: 1 });
    await addStock(item.id, 2);
    notifications.notifyUsers.mockClear();

    const results = await Promise.allSettled([
      issueToPlace(item.id, 1),
      issueToPlace(item.id, 1),
    ]);
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);

    expect((await service.getItem(item.id)).quantity).toBe(0);
    expect(notifications.notifyUsers).toHaveBeenCalledTimes(1);
    const [recipientIds, type, , , data] = notifications.notifyUsers.mock
      .calls[0] as [
      string[],
      NotificationType,
      string,
      string,
      Record<string, string>,
    ];
    expect(type).toBe(NotificationType.InventoryLowStock);
    expect(recipientIds.sort()).toEqual([admin.id, accountant.id].sort());
    expect(recipientIds).not.toContain(ordinaryTeacher.id);
    expect(recipientIds).not.toContain(inactiveAccountant.id);
    expect(data).toEqual({ itemId: item.id });

    // Already below the level: another decrement is not a new crossing.
    await expect(issueToPlace(item.id, 1)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(notifications.notifyUsers).toHaveBeenCalledTimes(1);
  });

  it('does not roll back the stock move when low-stock notification fails', async () => {
    const item = await createItem({ reorderLevel: 2 });
    await addStock(item.id, 3);
    notifications.notifyUsers.mockRejectedValueOnce(new Error('push down'));

    const issue = await issueToPlace(item.id, 2);

    expect(issue.id).toBeTruthy();
    expect((await service.getItem(item.id)).quantity).toBe(1);
    const saved = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: issue.id },
    });
    expect(saved.delta).toBe(-2);
    expect(logger.warn).toHaveBeenCalled();
  });

  it('rejects purchase and issue on inactive items but allows return, write-off and adjustment', async () => {
    const returnable = await createItem({ isReturnable: true });
    await addStock(returnable.id, 2);
    const issue = await issueToPlace(returnable.id, 1);
    await service.deactivateItem(returnable.id);

    await expect(
      service.purchase(
        { itemId: returnable.id, quantity: 1, requestId: reqId() },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(issueToPlace(returnable.id, 1)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    await service.returnTransaction(
      { issueId: issue.id, quantity: 1, requestId: reqId() },
      admin.authId,
    );
    expect((await service.getItem(returnable.id)).quantity).toBe(2);

    await service.writeOff(
      {
        itemId: returnable.id,
        quantity: 1,
        note: 'Damaged while inactive',
        requestId: reqId(),
      },
      admin.authId,
    );
    await service.adjust(
      {
        itemId: returnable.id,
        quantity: 1,
        note: 'Count correction',
        requestId: reqId(),
      },
      admin.authId,
    );
    expect((await service.getItem(returnable.id)).quantity).toBe(2);

    const reactivated = await service.reactivateItem(returnable.id);
    expect(reactivated.isActive).toBe(true);
  });

  it('validates issue targets, notes and conditional decrements', async () => {
    const item = await createItem();
    await addStock(item.id, 3);
    const teacher = await seedUser({ role: 'Teacher', name: 'Teacher' });
    const inactiveTeacher = await seedUser({
      role: 'Teacher',
      isActive: false,
    });
    const student = await seedUser({ role: 'Student' });

    await expect(issueToPlace(item.id, 1, reqId())).resolves.toBeTruthy();
    await expect(
      service.issue(
        { itemId: item.id, quantity: 1, requestId: reqId() },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.issue(
        {
          itemId: item.id,
          quantity: 1,
          issuedToId: student.id,
          requestId: reqId(),
        },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.issue(
        {
          itemId: item.id,
          quantity: 1,
          issuedToId: inactiveTeacher.id,
          requestId: reqId(),
        },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await service.issue(
      {
        itemId: item.id,
        quantity: 1,
        issuedToId: teacher.id,
        requestId: reqId(),
      },
      admin.authId,
    );
    await service.issue(
      {
        itemId: item.id,
        quantity: 1,
        issuedToId: admin.id,
        requestId: reqId(),
      },
      admin.authId,
    );

    await expect(
      service.writeOff(
        { itemId: item.id, quantity: 1, note: '   ', requestId: reqId() },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.adjust(
        { itemId: item.id, quantity: 1, note: '', requestId: reqId() },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.adjust(
        { itemId: item.id, quantity: 0, note: 'Zero', requestId: reqId() },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.adjust(
        { itemId: item.id, quantity: -4, note: 'Too many', requestId: reqId() },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect((await service.getItem(item.id)).quantity).toBe(0);
  });

  it('summarises and filters history using IST calendar dates', async () => {
    const category = await service.createCategory({ name: 'Lab' });
    const item = await service.createItem({
      name: 'Filter paper',
      unit: 'box',
      categoryId: category.id,
      reorderLevel: 5,
      isReturnable: false,
      location: 'Lab store',
    });
    await service.purchase(
      {
        itemId: item.id,
        quantity: 2,
        unitCost: 15,
        requestId: reqId(),
      },
      admin.authId,
    );

    const today = inventoryToday();
    const summary = await service.summary({ from: today, to: today });
    expect(summary).toEqual({
      itemCount: 1,
      lowStockCount: 1,
      outstandingCount: 0,
      purchaseSpend: 30,
    });

    const history = await service.listTransactions({
      itemId: item.id,
      type: InventoryTransactionType.Purchase,
      personId: admin.id,
      from: today,
      to: today,
    });
    expect(history.total).toBe(1);
    expect(history.items[0]?.delta).toBe(2);

    const search = await service.listItems({
      search: 'filter',
      lowStock: true,
      active: true,
    });
    expect(search.total).toBe(1);

    await expect(
      service.listTransactions({ from: '2026-12-31', to: '2026-12-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(service.deleteCategory(category.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.listStaff()).resolves.toEqual(
      expect.arrayContaining([{ id: admin.id, name: admin.name }]),
    );
  });
});
