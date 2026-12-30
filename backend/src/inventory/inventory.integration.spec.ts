import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import {
  InventoryLocationType,
  InventoryTransactionType,
  NotificationType,
  PrismaClient,
  WriteOffRequestStatus,
  type Role,
} from '@/generated/prisma';
import type { LoggerService } from '@/logger/logger.service';
import type { NotificationService } from '@/notification/notification.service';
import type { PrismaService } from '@/prisma/prisma.service';
import type { ProfileRedisService } from '@/redis/redis.service';
import { inventoryToday } from './inventory-date.util';
import { InventoryService } from './inventory.service';

/**
 * Real-PostgreSQL integration coverage for inventory concurrency, room
 * operations, invariants and idempotency. Opt-in, like the library integration
 * spec:
 *
 *   INVENTORY_TEST_DATABASE_URL=postgresql://nnpu:nnpu@127.0.0.1:55433/nnpu_inventory_scratch?schema=public \
 *     npx jest src/inventory/inventory.integration.spec.ts --runInBand
 *
 * It truncates tables, so it refuses a non-local host.
 */
const TEST_DATABASE_URL = process.env['INVENTORY_TEST_DATABASE_URL'];
const describeWithDatabase = TEST_DATABASE_URL ? describe : describe.skip;

const reqId = () => randomUUID();
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
      'TRUNCATE TABLE "InventoryFine", "InventoryWriteOffRequest", "InventoryTransaction", "InventoryItem", "InventoryCategory", "InventoryLocation", "Notification", "DeviceToken", "Auth", "PersonalDetails", "User", "Section", "Class", "AcademicYear" CASCADE',
    );
    admin = await seedUser({ role: 'Admin', name: 'Admin User' });
  });

  afterEach(async () => {
    // Every action must leave SUM(delta) equal to the cached spare quantity,
    // including failed or concurrent ones.
    await assertLedgerInvariant();
  });

  async function assertLedgerInvariant() {
    const sums = await prisma.$queryRaw<
      Array<{ itemId: string; total: number }>
    >`
      SELECT "itemId", COALESCE(SUM("delta"), 0)::int AS "total"
      FROM "InventoryTransaction"
      GROUP BY "itemId"
    `;
    const items = await prisma.inventoryItem.findMany({
      select: { id: true, quantity: true },
    });
    const byItem = new Map(sums.map((row) => [row.itemId, row.total]));
    for (const item of items) {
      expect({
        itemId: item.id,
        ledgerSum: byItem.get(item.id) ?? 0,
        quantity: item.quantity,
      }).toEqual({
        itemId: item.id,
        ledgerSum: item.quantity,
        quantity: item.quantity,
      });
    }
  }

  async function seedUser(
    options: {
      role?: Role;
      name?: string;
      isActive?: boolean;
      isAccountant?: boolean;
      sectionId?: string;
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
        ...(options.sectionId ? { sectionId: options.sectionId } : {}),
        details: { create: { name, email: `${id}@example.test` } },
        auth: {
          create: { authId, password: 'not-used-in-inventory-tests' },
        },
      },
    });
    return { id, authId, name };
  }

  async function seedSection(
    options: {
      year?: string;
      className?: string;
      name?: string;
    } = {},
  ) {
    const academicYear = await prisma.academicYear.create({
      data: {
        label: options.year ?? '2026-27',
        startDate: new Date('2026-06-01'),
        endDate: new Date('2027-04-30'),
      },
    });
    const classRow = await prisma.class.create({
      data: { name: options.className ?? '1st PUC' },
    });
    return prisma.section.create({
      data: {
        name: options.name ?? '1-SCI-A',
        session: 'SCI-A',
        classId: classRow.id,
        academicYearId: academicYear.id,
      },
    });
  }

  async function createItem(
    options: {
      name?: string;
      reorderLevel?: number;
      isReturnable?: boolean;
      shelf?: string;
    } = {},
  ) {
    return service.createItem({
      name: options.name ?? `Item ${randomUUID()}`,
      unit: 'piece',
      reorderLevel: options.reorderLevel ?? 0,
      isReturnable: options.isReturnable ?? false,
      shelf: options.shelf ?? 'Store room',
    });
  }

  async function createLocation(
    name = `Room ${randomUUID()}`,
    type: InventoryLocationType = 'Lab',
  ) {
    return service.createLocation({ name, type });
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

  const issueToLocation = (
    itemId: string,
    locationId: string,
    quantity: number,
    requestId = reqId(),
  ) => service.issue({ itemId, quantity, locationId, requestId }, admin.authId);

  const issueToStaff = (
    itemId: string,
    issuedToId: string,
    quantity: number,
    requestId = reqId(),
  ) => service.issue({ itemId, quantity, issuedToId, requestId }, admin.authId);

  const roomQuantity = async (locationId: string, itemId: string) => {
    const location = await service.getLocation(locationId);
    return location.items.find((item) => item.itemId === itemId)?.quantity ?? 0;
  };

  it('allows only one of two simultaneous issues of the last unit', async () => {
    const item = await createItem({ reorderLevel: 0, isReturnable: true });
    const location = await createLocation();
    await addStock(item.id, 1);

    const results = await Promise.allSettled([
      issueToLocation(item.id, location.id, 1),
      issueToLocation(item.id, location.id, 1),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toBeInstanceOf(ConflictException);

    const stored = await service.getItem(item.id);
    expect(stored.quantity).toBe(0);
    expect(stored.totalOwned).toBe(1);
    expect(await roomQuantity(location.id, item.id)).toBe(1);
    const issueRows = await prisma.inventoryTransaction.findMany({
      where: { itemId: item.id, type: 'Issue' },
    });
    expect(issueRows).toHaveLength(1);
    expect(issueRows[0]?.delta).toBe(-1);
    expect(issueRows[0]?.locationId).toBe(location.id);
  });

  it('returns the same row and changes stock once for concurrent duplicate issue requestIds', async () => {
    const item = await createItem({ isReturnable: true });
    const location = await createLocation();
    await addStock(item.id, 1);
    notifications.notifyUsers.mockClear();
    const requestId = reqId();

    const [first, second] = await Promise.all([
      issueToLocation(item.id, location.id, 1, requestId),
      issueToLocation(item.id, location.id, 1, requestId),
    ]);

    expect(first.id).toBe(second.id);
    expect(first.type).toBe(InventoryTransactionType.Issue);
    expect((await service.getItem(item.id)).quantity).toBe(0);
    expect(await roomQuantity(location.id, item.id)).toBe(1);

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
    const location = await createLocation();
    await addStock(item.id, 2);
    const issue = await issueToLocation(item.id, location.id, 2);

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
    expect(await roomQuantity(location.id, item.id)).toBe(0);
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
    const location = await createLocation();
    await addStock(item.id, 1);
    const issue = await issueToLocation(item.id, location.id, 1);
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
    expect(await roomQuantity(location.id, item.id)).toBe(0);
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
    const item = await createItem({
      reorderLevel: 0,
      isReturnable: true,
    });
    const location = await createLocation();

    const purchaseId = reqId();
    const purchase1 = await service.purchase(
      {
        itemId: item.id,
        quantity: 3,
        unitCost: 10,
        requestId: purchaseId,
      },
      admin.authId,
    );
    const purchase2 = await service.purchase(
      {
        itemId: item.id,
        quantity: 3,
        unitCost: 99,
        requestId: purchaseId,
      },
      admin.authId,
    );
    expect(purchase2.id).toBe(purchase1.id);
    expect((await service.getItem(item.id)).quantity).toBe(3);

    const adjustId = reqId();
    const adjust1 = await service.adjust(
      {
        itemId: item.id,
        quantity: 5,
        note: 'Opening stock',
        requestId: adjustId,
      },
      admin.authId,
    );
    const adjust2 = await service.adjust(
      {
        itemId: item.id,
        quantity: 5,
        note: 'Retry',
        requestId: adjustId,
      },
      admin.authId,
    );
    expect(adjust2.id).toBe(adjust1.id);
    expect((await service.getItem(item.id)).quantity).toBe(8);

    const issueId = reqId();
    const issue1 = await issueToLocation(item.id, location.id, 2, issueId);
    const issue2 = await issueToLocation(item.id, location.id, 2, issueId);
    expect(issue2.id).toBe(issue1.id);
    expect((await service.getItem(item.id)).quantity).toBe(6);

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
    expect((await service.getItem(item.id)).quantity).toBe(7);

    const writeOffId = reqId();
    const writeOff1 = await service.writeOff(
      {
        itemId: item.id,
        quantity: 1,
        note: 'Broken',
        requestId: writeOffId,
      },
      admin.authId,
    );
    const writeOff2 = await service.writeOff(
      {
        itemId: item.id,
        quantity: 1,
        note: 'Broken',
        requestId: writeOffId,
      },
      admin.authId,
    );
    expect(writeOff2.id).toBe(writeOff1.id);
    expect((await service.getItem(item.id)).quantity).toBe(6);
    expect(await roomQuantity(location.id, item.id)).toBe(1);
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
      issueToStaff(item.id, admin.id, 1),
      issueToStaff(item.id, accountant.id, 1),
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
    await expect(issueToStaff(item.id, admin.id, 1)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(notifications.notifyUsers).toHaveBeenCalledTimes(1);
  });

  it('does not roll back the stock move when low-stock notification fails', async () => {
    const item = await createItem({ reorderLevel: 2 });
    await addStock(item.id, 3);
    notifications.notifyUsers.mockRejectedValueOnce(new Error('push down'));

    const issue = await issueToStaff(item.id, admin.id, 2);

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
    const location = await createLocation();
    await addStock(returnable.id, 2);
    const issue = await issueToLocation(returnable.id, location.id, 1);
    await service.deactivateItem(returnable.id);

    await expect(
      service.purchase(
        { itemId: returnable.id, quantity: 1, requestId: reqId() },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      issueToLocation(returnable.id, location.id, 1),
    ).rejects.toBeInstanceOf(BadRequestException);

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
    const item = await createItem({ isReturnable: true });
    const consumable = await createItem({ isReturnable: false });
    const location = await createLocation();
    const inactiveLocation = await createLocation();
    await service.deactivateLocation(inactiveLocation.id);
    await addStock(item.id, 3);
    await addStock(consumable.id, 1);
    const teacher = await seedUser({ role: 'Teacher', name: 'Teacher' });
    const inactiveTeacher = await seedUser({
      role: 'Teacher',
      isActive: false,
    });
    const student = await seedUser({ role: 'Student' });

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
    await expect(
      issueToLocation(item.id, 'missing-location', 1),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      issueToLocation(item.id, inactiveLocation.id, 1),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      issueToLocation(consumable.id, location.id, 1),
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
    await issueToLocation(item.id, location.id, 1);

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
    expect(await roomQuantity(location.id, item.id)).toBe(1);
  });

  it('summarises and filters history using IST calendar dates', async () => {
    const category = await service.createCategory({ name: 'Lab' });
    const item = await service.createItem({
      name: 'Filter paper',
      unit: 'box',
      categoryId: category.id,
      reorderLevel: 5,
      isReturnable: false,
      shelf: 'Lab store',
    });
    const location = await createLocation();
    await service.purchase(
      {
        itemId: item.id,
        quantity: 2,
        unitCost: 15,
        requestId: reqId(),
      },
      admin.authId,
    );
    await issueToLocation(item.id, location.id, 0, reqId()).catch(
      () => undefined,
    );
    const returnable = await createItem({
      name: 'Lab coats',
      isReturnable: true,
    });
    await addStock(returnable.id, 1);
    await issueToLocation(returnable.id, location.id, 1);

    const today = inventoryToday();
    const summary = await service.summary({ from: today, to: today });
    expect(summary).toEqual({
      itemCount: 2,
      lowStockCount: 2,
      outstandingCount: 1,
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

    const roomHistory = await service.listTransactions({
      locationId: location.id,
      type: InventoryTransactionType.Issue,
    });
    expect(roomHistory.total).toBe(1);
    expect(roomHistory.items[0]?.location?.name).toBe(location.name);

    const search = await service.listItems({
      search: 'filter',
      lowStock: true,
      active: true,
    });
    expect(search.total).toBe(1);
    expect(search.items[0]?.shelf).toBe('Lab store');
    expect(search.items[0]?.totalOwned).toBe(2);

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

  it('manages locations and shows spare, total owned and per-room counts', async () => {
    const item = await createItem({ isReturnable: true });
    const location = await createLocation('Physics Lab', 'Lab');
    await addStock(item.id, 5);

    await expect(
      service.createLocation({ name: 'Physics Lab', type: 'Lab' }),
    ).rejects.toBeInstanceOf(ConflictException);
    const renamed = await service.updateLocation(location.id, {
      name: 'Physics Laboratory',
    });
    expect(renamed.name).toBe('Physics Laboratory');
    expect(renamed.itemCount).toBe(0);

    await service.placeInLocation(
      location.id,
      { itemId: item.id, quantity: 2, requestId: reqId() },
      admin.authId,
    );
    await service.placeInLocation(
      location.id,
      { itemId: item.id, quantity: 1, requestId: reqId() },
      admin.authId,
    );

    const itemView = await service.getItem(item.id);
    expect(itemView.quantity).toBe(2);
    expect(itemView.totalOwned).toBe(5);
    expect(itemView.locations).toEqual([
      {
        locationId: location.id,
        locationName: 'Physics Laboratory',
        locationType: InventoryLocationType.Lab,
        quantity: 3,
      },
    ]);

    const listed = await service.listLocations();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      id: location.id,
      itemCount: 1,
      totalUnits: 3,
    });

    const detail = await service.getLocation(location.id);
    expect(detail.items).toHaveLength(1);
    expect(detail.items[0]).toMatchObject({
      itemId: item.id,
      quantity: 3,
    });

    await expect(
      service.deactivateLocation(location.id),
    ).rejects.toBeInstanceOf(ConflictException);

    await service.sendBackToStore(
      location.id,
      { itemId: item.id, quantity: 3, requestId: reqId() },
      admin.authId,
    );
    const deactivated = await service.deactivateLocation(location.id);
    expect(deactivated.isActive).toBe(false);
    expect(deactivated.itemCount).toBe(0);

    await expect(
      service.placeInLocation(
        location.id,
        { itemId: item.id, quantity: 1, requestId: reqId() },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const reactivated = await service.reactivateLocation(location.id);
    expect(reactivated.isActive).toBe(true);
  });

  it('sends room stock back to the store FIFO across multiple issue rows', async () => {
    const item = await createItem({ isReturnable: true });
    const location = await createLocation();
    await addStock(item.id, 4);
    const older = await issueToLocation(item.id, location.id, 2);
    await delay(5);
    const newer = await issueToLocation(item.id, location.id, 2);
    const requestId = reqId();

    const rows = await service.sendBackToStore(
      location.id,
      { itemId: item.id, quantity: 3, requestId, note: 'Back to store' },
      admin.authId,
    );

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.type)).toEqual([
      InventoryTransactionType.Return,
      InventoryTransactionType.Return,
    ]);
    expect(rows.map((row) => row.delta)).toEqual([2, 1]);
    expect(rows.map((row) => row.actionIndex)).toEqual([0, 1]);

    const savedOlder = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: older.id },
    });
    const savedNewer = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: newer.id },
    });
    expect(savedOlder.returnedQuantity).toBe(2);
    expect(savedNewer.returnedQuantity).toBe(1);

    const itemView = await service.getItem(item.id);
    expect(itemView.quantity).toBe(3);
    expect(itemView.totalOwned).toBe(4);
    expect(await roomQuantity(location.id, item.id)).toBe(1);

    await expect(
      service.sendBackToStore(
        location.id,
        { itemId: item.id, quantity: 2, requestId: reqId() },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('applies a multi-row send-back once for concurrent duplicate requestIds', async () => {
    const item = await createItem({ isReturnable: true });
    const location = await createLocation();
    await addStock(item.id, 4);
    await issueToLocation(item.id, location.id, 2);
    await delay(5);
    await issueToLocation(item.id, location.id, 2);
    const requestId = reqId();

    const [first, second] = await Promise.all([
      service.sendBackToStore(
        location.id,
        { itemId: item.id, quantity: 3, requestId },
        admin.authId,
      ),
      service.sendBackToStore(
        location.id,
        { itemId: item.id, quantity: 3, requestId },
        admin.authId,
      ),
    ]);

    expect(first.map((row) => row.id)).toEqual(second.map((row) => row.id));
    expect(first).toHaveLength(2);
    expect((await service.getItem(item.id)).quantity).toBe(3);
    expect(await roomQuantity(location.id, item.id)).toBe(1);
    const stored = await prisma.inventoryTransaction.findMany({
      where: { requestId },
    });
    expect(stored).toHaveLength(2);
  });

  it('moves room stock FIFO and rejects same-room moves', async () => {
    const item = await createItem({ isReturnable: true });
    const source = await createLocation('Source Lab');
    const destination = await createLocation('Destination Lab');
    await addStock(item.id, 4);
    const older = await issueToLocation(item.id, source.id, 2);
    await delay(5);
    const newer = await issueToLocation(item.id, source.id, 2);

    await expect(
      service.moveFromLocation(
        source.id,
        {
          itemId: item.id,
          quantity: 1,
          toLocationId: source.id,
          requestId: reqId(),
        },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const rows = await service.moveFromLocation(
      source.id,
      {
        itemId: item.id,
        quantity: 3,
        toLocationId: destination.id,
        requestId: reqId(),
      },
      admin.authId,
    );

    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.type)).toEqual([
      InventoryTransactionType.Return,
      InventoryTransactionType.Return,
      InventoryTransactionType.Issue,
    ]);
    expect(rows.map((row) => row.delta)).toEqual([2, 1, -3]);
    expect(rows.map((row) => row.actionIndex)).toEqual([0, 1, 2]);
    expect(rows[2]?.locationId).toBe(destination.id);

    const savedOlder = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: older.id },
    });
    const savedNewer = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: newer.id },
    });
    expect(savedOlder.returnedQuantity).toBe(2);
    expect(savedNewer.returnedQuantity).toBe(1);

    const itemView = await service.getItem(item.id);
    expect(itemView.quantity).toBe(0);
    expect(itemView.totalOwned).toBe(4);
    expect(await roomQuantity(source.id, item.id)).toBe(1);
    expect(await roomQuantity(destination.id, item.id)).toBe(3);
  });

  it('applies concurrent duplicate moves once', async () => {
    const item = await createItem({ isReturnable: true });
    const source = await createLocation('Source Lab');
    const destination = await createLocation('Destination Lab');
    await addStock(item.id, 2);
    await issueToLocation(item.id, source.id, 2);
    const requestId = reqId();

    const [first, second] = await Promise.all([
      service.moveFromLocation(
        source.id,
        {
          itemId: item.id,
          quantity: 1,
          toLocationId: destination.id,
          requestId,
        },
        admin.authId,
      ),
      service.moveFromLocation(
        source.id,
        {
          itemId: item.id,
          quantity: 1,
          toLocationId: destination.id,
          requestId,
        },
        admin.authId,
      ),
    ]);

    expect(first.map((row) => row.id)).toEqual(second.map((row) => row.id));
    expect(first).toHaveLength(2);
    expect(await roomQuantity(source.id, item.id)).toBe(1);
    expect(await roomQuantity(destination.id, item.id)).toBe(1);
    expect((await service.getItem(item.id)).quantity).toBe(0);
    const stored = await prisma.inventoryTransaction.findMany({
      where: { requestId },
    });
    expect(stored).toHaveLength(2);
  });

  it('allows only one of two simultaneous moves of the last room unit', async () => {
    const item = await createItem({ isReturnable: true });
    const source = await createLocation('Source Lab');
    const destinationA = await createLocation('Destination A');
    const destinationB = await createLocation('Destination B');
    await addStock(item.id, 1);
    await issueToLocation(item.id, source.id, 1);

    const results = await Promise.allSettled([
      service.moveFromLocation(
        source.id,
        {
          itemId: item.id,
          quantity: 1,
          toLocationId: destinationA.id,
          requestId: reqId(),
        },
        admin.authId,
      ),
      service.moveFromLocation(
        source.id,
        {
          itemId: item.id,
          quantity: 1,
          toLocationId: destinationB.id,
          requestId: reqId(),
        },
        admin.authId,
      ),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );
    expect(await roomQuantity(source.id, item.id)).toBe(0);
    const destTotal =
      (await roomQuantity(destinationA.id, item.id)) +
      (await roomQuantity(destinationB.id, item.id));
    expect(destTotal).toBe(1);
    expect((await service.getItem(item.id)).quantity).toBe(0);
  });

  it('writes off room stock FIFO with a required note and a paired return', async () => {
    const item = await createItem({ isReturnable: true });
    const location = await createLocation();
    await addStock(item.id, 3);
    const older = await issueToLocation(item.id, location.id, 2);
    await delay(5);
    const newer = await issueToLocation(item.id, location.id, 1);

    await expect(
      service.writeOffFromLocation(
        location.id,
        {
          itemId: item.id,
          quantity: 1,
          note: '   ',
          requestId: reqId(),
        },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const rows = await service.writeOffFromLocation(
      location.id,
      {
        itemId: item.id,
        quantity: 3,
        note: 'Broken in lab',
        requestId: reqId(),
      },
      admin.authId,
    );

    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.type)).toEqual([
      InventoryTransactionType.Return,
      InventoryTransactionType.Return,
      InventoryTransactionType.WriteOff,
    ]);
    expect(rows.map((row) => row.delta)).toEqual([2, 1, -3]);
    expect(rows.map((row) => row.actionIndex)).toEqual([0, 1, 2]);
    expect(rows[2]?.note).toBe('Broken in lab');
    expect(rows[2]?.locationId).toBe(location.id);

    const savedOlder = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: older.id },
    });
    const savedNewer = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: newer.id },
    });
    expect(savedOlder.returnedQuantity).toBe(2);
    expect(savedNewer.returnedQuantity).toBe(1);

    const itemView = await service.getItem(item.id);
    expect(itemView.quantity).toBe(0);
    expect(itemView.totalOwned).toBe(0);
    expect(await roomQuantity(location.id, item.id)).toBe(0);
  });

  it('applies concurrent duplicate room write-offs once across multiple rows', async () => {
    const item = await createItem({ isReturnable: true });
    const location = await createLocation();
    await addStock(item.id, 2);
    await issueToLocation(item.id, location.id, 1);
    await delay(5);
    await issueToLocation(item.id, location.id, 1);
    const requestId = reqId();

    const [first, second] = await Promise.all([
      service.writeOffFromLocation(
        location.id,
        { itemId: item.id, quantity: 2, note: 'Lost', requestId },
        admin.authId,
      ),
      service.writeOffFromLocation(
        location.id,
        { itemId: item.id, quantity: 2, note: 'Lost', requestId },
        admin.authId,
      ),
    ]);

    expect(first.map((row) => row.id)).toEqual(second.map((row) => row.id));
    expect(first).toHaveLength(3);
    expect(await roomQuantity(location.id, item.id)).toBe(0);
    expect((await service.getItem(item.id)).quantity).toBe(0);
    const stored = await prisma.inventoryTransaction.findMany({
      where: { requestId },
    });
    expect(stored).toHaveLength(3);
  });

  it('allows only one of two simultaneous write-offs of the last room unit', async () => {
    const item = await createItem({ isReturnable: true });
    const location = await createLocation();
    await addStock(item.id, 1);
    await issueToLocation(item.id, location.id, 1);

    const results = await Promise.allSettled([
      service.writeOffFromLocation(
        location.id,
        { itemId: item.id, quantity: 1, note: 'Lost', requestId: reqId() },
        admin.authId,
      ),
      service.writeOffFromLocation(
        location.id,
        { itemId: item.id, quantity: 1, note: 'Lost', requestId: reqId() },
        admin.authId,
      ),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );
    expect(await roomQuantity(location.id, item.id)).toBe(0);
    expect((await service.getItem(item.id)).quantity).toBe(0);
  });

  it('rejects a requestId reused for a different item, action or quantity', async () => {
    const itemA = await createItem({ isReturnable: true });
    const itemB = await createItem({ isReturnable: true });
    const source = await createLocation('Source');
    const destination = await createLocation('Destination');
    await addStock(itemA.id, 4);
    await addStock(itemB.id, 1);
    const purchaseId = reqId();

    await service.purchase(
      { itemId: itemA.id, quantity: 2, requestId: purchaseId },
      admin.authId,
    );
    await expect(
      service.purchase(
        { itemId: itemB.id, quantity: 2, requestId: purchaseId },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.purchase(
        { itemId: itemA.id, quantity: 1, requestId: purchaseId },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.issue(
        {
          itemId: itemA.id,
          quantity: 2,
          issuedToId: admin.id,
          requestId: purchaseId,
        },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect((await service.getItem(itemA.id)).quantity).toBe(6);
    expect((await service.getItem(itemB.id)).quantity).toBe(1);

    const moveId = reqId();
    await service
      .moveFromLocation(
        source.id,
        {
          itemId: itemA.id,
          quantity: 1,
          toLocationId: destination.id,
          requestId: moveId,
        },
        admin.authId,
      )
      .catch(() => undefined);
    // Put one unit in source first, then use a fresh requestId for the move.
    await issueToLocation(itemA.id, source.id, 1);
    const realMoveId = reqId();
    await service.moveFromLocation(
      source.id,
      {
        itemId: itemA.id,
        quantity: 1,
        toLocationId: destination.id,
        requestId: realMoveId,
      },
      admin.authId,
    );
    await expect(
      service.writeOffFromLocation(
        source.id,
        {
          itemId: itemA.id,
          quantity: 1,
          note: 'Different action',
          requestId: realMoveId,
        },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.moveFromLocation(
        source.id,
        {
          itemId: itemA.id,
          quantity: 2,
          toLocationId: destination.id,
          requestId: realMoveId,
        },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not let room deactivation race with placing into the room', async () => {
    for (let round = 0; round < 5; round += 1) {
      const item = await createItem({ isReturnable: true });
      const location = await createLocation(`Race Lab ${round}`);
      await addStock(item.id, 1);

      const results = await Promise.allSettled([
        service.placeInLocation(
          location.id,
          { itemId: item.id, quantity: 1, requestId: reqId() },
          admin.authId,
        ),
        service.deactivateLocation(location.id),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);

      const finalLocation = await service.getLocation(location.id);
      const held = finalLocation.items.find(
        (entry) => entry.itemId === item.id,
      )?.quantity;
      if (results[0]?.status === 'fulfilled') {
        expect(finalLocation.isActive).toBe(true);
        expect(held).toBe(1);
        expect((results[1] as PromiseRejectedResult).reason).toBeInstanceOf(
          ConflictException,
        );
      } else {
        expect(finalLocation.isActive).toBe(false);
        expect(held).toBeUndefined();
        expect(results[0].reason).toBeInstanceOf(BadRequestException);
      }
    }
  });
  // ───────────────────── lab in-charge / write-off requests ─────────────────────

  const assignInCharge = async (
    locationId: string,
    inChargeId: string | null,
  ) => service.setLocationInCharge(locationId, { inChargeId });

  const requestWriteOff = (
    locationId: string,
    itemId: string,
    quantity: number,
    userRef: string,
    overrides: Partial<{
      reason: string;
      requestId: string;
      fine: { studentId: string; amount: number };
    }> = {},
  ) =>
    service.createWriteOffRequest(userRef, {
      locationId,
      itemId,
      quantity,
      reason: overrides.reason ?? 'Broken in lab',
      requestId: overrides.requestId ?? reqId(),
      ...(overrides.fine ? { fine: overrides.fine } : {}),
    });

  async function roomWithItems(
    quantity: number,
    options: { isReturnable?: boolean; name?: string } = {},
  ) {
    const item = await createItem({
      isReturnable: options.isReturnable ?? true,
    });
    const location = await createLocation(options.name);
    await addStock(item.id, quantity);
    await issueToLocation(item.id, location.id, quantity);
    return { item, location };
  }

  it('assigns only an active teacher, allows several rooms and invalidates both profile caches', async () => {
    const roomA = await createLocation('Lab A');
    const roomB = await createLocation('Lab B');
    const teacher = await seedUser({ role: 'Teacher', name: 'Lab Teacher' });
    const otherTeacher = await seedUser({ role: 'Teacher', name: 'Other' });
    const inactive = await seedUser({
      role: 'Teacher',
      name: 'Inactive',
      isActive: false,
    });
    const student = await seedUser({ role: 'Student', name: 'Student' });
    profileRedis.del.mockClear();

    const assigned = await assignInCharge(roomA.id, teacher.id);
    expect(assigned.inCharge).toEqual({ id: teacher.id, name: teacher.name });
    expect(profileRedis.del).toHaveBeenCalledWith(`me:${teacher.authId}`);

    // One teacher may hold multiple rooms.
    const second = await assignInCharge(roomB.id, teacher.id);
    expect(second.inCharge?.id).toBe(teacher.id);

    // Replacing the assignment invalidates both old and new teachers.
    profileRedis.del.mockClear();
    const replaced = await assignInCharge(roomA.id, otherTeacher.id);
    expect(replaced.inCharge?.id).toBe(otherTeacher.id);
    expect(profileRedis.del).toHaveBeenCalledWith(`me:${teacher.authId}`);
    expect(profileRedis.del).toHaveBeenCalledWith(`me:${otherTeacher.authId}`);

    await expect(assignInCharge(roomA.id, inactive.id)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(assignInCharge(roomA.id, student.id)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      assignInCharge(roomA.id, 'missing-user'),
    ).rejects.toBeInstanceOf(NotFoundException);

    const cleared = await assignInCharge(roomA.id, null);
    expect(cleared.inCharge).toBeNull();
  });

  it('gives an in-charge only own rooms, minimal fields, and refuses another teacher room', async () => {
    const teacherA = await seedUser({ role: 'Teacher', name: 'Teacher A' });
    const teacherB = await seedUser({ role: 'Teacher', name: 'Teacher B' });
    const { item, location: roomA } = await roomWithItems(3, {
      name: 'Room A',
    });
    const { location: roomB } = await roomWithItems(1, { name: 'Room B' });
    await assignInCharge(roomA.id, teacherA.id);
    await assignInCharge(roomB.id, teacherB.id);

    // Paid purchase data exists in the ledger but must not leak to teachers.
    await service.purchase(
      {
        itemId: item.id,
        quantity: 1,
        unitCost: 450,
        vendorName: 'Secret Vendor',
        billNumber: 'BILL-9',
        requestId: reqId(),
      },
      admin.authId,
    );

    const labs = await service.listMyLabs(teacherA.authId);
    expect(labs.map((room) => room.id)).toEqual([roomA.id]);
    expect(Object.keys(labs[0]).sort()).toEqual(
      [
        'id',
        'name',
        'type',
        'isActive',
        'itemCount',
        'totalUnits',
        'items',
      ].sort(),
    );
    expect(labs[0].items).toEqual([
      {
        itemId: item.id,
        name: item.name,
        unit: item.unit,
        quantity: 3,
      },
    ]);
    expect(Object.keys(labs[0].items[0]).sort()).toEqual(
      ['itemId', 'name', 'unit', 'quantity'].sort(),
    );
    const serialized = JSON.stringify(labs);
    expect(serialized).not.toContain('Secret Vendor');
    expect(serialized).not.toContain('unitCost');
    expect(serialized).not.toContain('vendorName');
    expect(serialized).not.toContain('shelf');
    expect(serialized).not.toContain(roomB.id);

    const request = await requestWriteOff(
      roomA.id,
      item.id,
      1,
      teacherA.authId,
    );
    expect(Object.keys(request).sort()).toEqual(
      [
        'id',
        'locationId',
        'location',
        'itemId',
        'item',
        'quantity',
        'reason',
        'status',
        'decisionNote',
        'decidedAt',
        'createdAt',
        'updatedAt',
        'proposedFine',
      ].sort(),
    );
    expect(request.location).toEqual({
      id: roomA.id,
      name: roomA.name,
      type: roomA.type,
    });
    expect(request.item).toEqual({
      id: item.id,
      name: item.name,
      unit: item.unit,
    });

    // Teacher B sees only their room's requests.
    expect(await service.listMyWriteOffRequests(teacherB.authId)).toEqual([]);
    expect(
      (await service.listMyWriteOffRequests(teacherA.authId)).map(
        (row) => row.id,
      ),
    ).toEqual([request.id]);

    // Teacher A cannot report/request anything for Teacher B's room.
    await expect(
      requestWriteOff(roomB.id, item.id, 1, teacherA.authId),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Admin (not in charge) is also refused by the service ownership check.
    await expect(
      requestWriteOff(roomA.id, item.id, 1, admin.authId),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('takes effect immediately when the in-charge assignment is removed', async () => {
    const teacher = await seedUser({ role: 'Teacher', name: 'Revoked' });
    const { item, location } = await roomWithItems(2);
    await assignInCharge(location.id, teacher.id);
    await requestWriteOff(location.id, item.id, 1, teacher.authId);

    await assignInCharge(location.id, null);

    expect(await service.listMyLabs(teacher.authId)).toEqual([]);
    expect(await service.listMyWriteOffRequests(teacher.authId)).toEqual([]);
    await expect(
      requestWriteOff(location.id, item.id, 1, teacher.authId),
    ).rejects.toBeInstanceOf(ForbiddenException);
    // Reports stay intact for the new owner/approvers.
    expect(await service.listWriteOffRequests()).toHaveLength(1);
  });

  it('changes no stock when a request is created and blocks amounts already pending', async () => {
    const teacher = await seedUser({ role: 'Teacher', name: 'Reporter' });
    const { item, location } = await roomWithItems(3);
    await assignInCharge(location.id, teacher.id);

    const request = await requestWriteOff(
      location.id,
      item.id,
      2,
      teacher.authId,
    );
    expect(request.status).toBe(WriteOffRequestStatus.Pending);
    expect(await roomQuantity(location.id, item.id)).toBe(3);
    expect((await service.getItem(item.id)).quantity).toBe(0);

    await expect(
      requestWriteOff(location.id, item.id, 2, teacher.authId),
    ).rejects.toBeInstanceOf(ConflictException);
    // 2 pending of 3 leaves exactly 1 available.
    await expect(
      requestWriteOff(location.id, item.id, 1, teacher.authId),
    ).resolves.toMatchObject({ status: WriteOffRequestStatus.Pending });
    await expect(
      requestWriteOff(location.id, item.id, 1, teacher.authId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('allows only one of two concurrent requests that together exceed the room count', async () => {
    const teacher = await seedUser({ role: 'Teacher', name: 'Race Teacher' });
    const { item, location } = await roomWithItems(3);
    await assignInCharge(location.id, teacher.id);

    const results = await Promise.allSettled([
      requestWriteOff(location.id, item.id, 2, teacher.authId),
      requestWriteOff(location.id, item.id, 2, teacher.authId),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );
    const pending = await prisma.inventoryWriteOffRequest.aggregate({
      where: {
        locationId: location.id,
        itemId: item.id,
        status: WriteOffRequestStatus.Pending,
      },
      _sum: { quantity: true },
    });
    expect(pending._sum.quantity).toBe(2);
    expect(await roomQuantity(location.id, item.id)).toBe(3);
  });

  it('is idempotent by requestId for a write-off request and rejects a changed payload', async () => {
    const teacher = await seedUser({ role: 'Teacher', name: 'Idempotent' });
    const { item, location } = await roomWithItems(2);
    await assignInCharge(location.id, teacher.id);
    const requestId = reqId();

    const [first, second] = await Promise.all([
      requestWriteOff(location.id, item.id, 1, teacher.authId, { requestId }),
      requestWriteOff(location.id, item.id, 1, teacher.authId, { requestId }),
    ]);
    expect(first.id).toBe(second.id);
    expect(
      await prisma.inventoryWriteOffRequest.count({ where: { requestId } }),
    ).toBe(1);

    // The retry with a trimmed-equivalent reason still returns the original.
    const third = await requestWriteOff(
      location.id,
      item.id,
      1,
      teacher.authId,
      { requestId, reason: '  Broken in lab  ' },
    );
    expect(third.id).toBe(first.id);

    await expect(
      requestWriteOff(location.id, item.id, 2, teacher.authId, { requestId }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      requestWriteOff(location.id, item.id, 1, teacher.authId, {
        requestId,
        reason: 'Different reason',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('decides a request once under concurrent approvals and reuses the room write-off ledger', async () => {
    const teacher = await seedUser({ role: 'Teacher', name: 'Requester' });
    const { item, location } = await roomWithItems(2);
    await assignInCharge(location.id, teacher.id);
    const request = await requestWriteOff(
      location.id,
      item.id,
      1,
      teacher.authId,
    );

    const results = await Promise.allSettled([
      service.approveWriteOffRequest(
        request.id,
        { note: 'Approved' },
        admin.authId,
      ),
      service.approveWriteOffRequest(request.id, {}, admin.authId),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );

    const saved = await prisma.inventoryWriteOffRequest.findUniqueOrThrow({
      where: { id: request.id },
    });
    expect(saved.status).toBe(WriteOffRequestStatus.Approved);
    expect(saved.decidedById).toBe(admin.id);
    expect(saved.decidedAt).toBeTruthy();
    expect(await roomQuantity(location.id, item.id)).toBe(1);
    // Paired Return (+1) and WriteOff (-1) leave spare stock unchanged at 0.
    expect((await service.getItem(item.id)).quantity).toBe(0);
    const ledger = await prisma.inventoryTransaction.findMany({
      where: { requestId: `writeoff-request-${request.id}` },
      orderBy: { actionIndex: 'asc' },
    });
    expect(ledger.map((row) => [row.type, row.delta])).toEqual([
      [InventoryTransactionType.Return, 1],
      [InventoryTransactionType.WriteOff, -1],
    ]);
  });

  it('lets only one of an approval and a rejection win a race', async () => {
    const teacher = await seedUser({ role: 'Teacher', name: 'Requester' });
    const { item, location } = await roomWithItems(2);
    await assignInCharge(location.id, teacher.id);
    const request = await requestWriteOff(
      location.id,
      item.id,
      1,
      teacher.authId,
    );

    const results = await Promise.allSettled([
      service.approveWriteOffRequest(request.id, {}, admin.authId),
      service.rejectWriteOffRequest(
        request.id,
        { note: 'Not actually broken' },
        admin.authId,
      ),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );

    const saved = await prisma.inventoryWriteOffRequest.findUniqueOrThrow({
      where: { id: request.id },
    });
    const ledgerCount = await prisma.inventoryTransaction.count({
      where: { requestId: `writeoff-request-${request.id}` },
    });
    if (saved.status === WriteOffRequestStatus.Approved) {
      expect(await roomQuantity(location.id, item.id)).toBe(1);
      expect(ledgerCount).toBe(2);
    } else {
      expect(saved.status).toBe(WriteOffRequestStatus.Rejected);
      expect(saved.decisionNote).toBe('Not actually broken');
      expect(await roomQuantity(location.id, item.id)).toBe(2);
      expect(ledgerCount).toBe(0);
    }
  });

  it('leaves a request Pending when approval no longer has enough room stock', async () => {
    const teacher = await seedUser({ role: 'Teacher', name: 'Requester' });
    const { item, location } = await roomWithItems(2);
    await assignInCharge(location.id, teacher.id);
    const request = await requestWriteOff(
      location.id,
      item.id,
      2,
      teacher.authId,
    );

    // Admin writes off one unit directly before the request is approved.
    await service.writeOffFromLocation(
      location.id,
      {
        itemId: item.id,
        quantity: 1,
        note: 'Direct write-off',
        requestId: reqId(),
      },
      admin.authId,
    );
    expect(await roomQuantity(location.id, item.id)).toBe(1);

    await expect(
      service.approveWriteOffRequest(request.id, {}, admin.authId),
    ).rejects.toBeInstanceOf(ConflictException);

    const saved = await prisma.inventoryWriteOffRequest.findUniqueOrThrow({
      where: { id: request.id },
    });
    expect(saved.status).toBe(WriteOffRequestStatus.Pending);
    expect(saved.decidedAt).toBeNull();
    expect(await roomQuantity(location.id, item.id)).toBe(1);
    expect(
      await prisma.inventoryTransaction.count({
        where: { requestId: `writeoff-request-${request.id}` },
      }),
    ).toBe(0);
  });

  it('refuses self-approval and requires a note to reject', async () => {
    const accountant = await seedUser({
      role: 'Teacher',
      name: 'Accountant In-Charge',
      isAccountant: true,
    });
    const { item, location } = await roomWithItems(1);
    await assignInCharge(location.id, accountant.id);
    const request = await requestWriteOff(
      location.id,
      item.id,
      1,
      accountant.authId,
    );

    await expect(
      service.approveWriteOffRequest(request.id, {}, accountant.authId),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.rejectWriteOffRequest(
        request.id,
        { note: '   ' },
        accountant.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const stillPending =
      await prisma.inventoryWriteOffRequest.findUniqueOrThrow({
        where: { id: request.id },
      });
    expect(stillPending.status).toBe(WriteOffRequestStatus.Pending);
    expect(await roomQuantity(location.id, item.id)).toBe(1);

    // A different approver may reject with a note.
    const rejected = await service.rejectWriteOffRequest(
      request.id,
      { note: 'Return it instead' },
      admin.authId,
    );
    expect(rejected.status).toBe(WriteOffRequestStatus.Rejected);
    expect(rejected.decisionNote).toBe('Return it instead');
    expect(rejected.requestedBy).toEqual({
      id: accountant.id,
      name: accountant.name,
    });
    expect(rejected.decidedBy).toEqual({ id: admin.id, name: admin.name });
    await expect(
      service.approveWriteOffRequest(request.id, {}, admin.authId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('blocks deactivating a room while a write-off request is pending', async () => {
    const teacher = await seedUser({ role: 'Teacher', name: 'Requester' });
    const { item, location } = await roomWithItems(1, { name: 'Empty Me' });
    await assignInCharge(location.id, teacher.id);
    const request = await requestWriteOff(
      location.id,
      item.id,
      1,
      teacher.authId,
    );

    // Return the item so the room holds nothing; the pending request still
    // blocks deactivation.
    await service.sendBackToStore(
      location.id,
      { itemId: item.id, quantity: 1, requestId: reqId() },
      admin.authId,
    );
    await expect(service.deactivateLocation(location.id)).rejects.toThrow(
      /pending write-off requests/i,
    );

    await service.rejectWriteOffRequest(
      request.id,
      { note: 'No longer needed' },
      admin.authId,
    );
    const deactivated = await service.deactivateLocation(location.id);
    expect(deactivated.isActive).toBe(false);
  });

  it('notifies approvers and the requester after commit, without rolling back on failure', async () => {
    const requester = await seedUser({ role: 'Teacher', name: 'Requester' });
    const accountant = await seedUser({
      role: 'Teacher',
      name: 'Accountant',
      isAccountant: true,
    });
    const inactiveAccountant = await seedUser({
      role: 'Teacher',
      name: 'Inactive Accountant',
      isAccountant: true,
      isActive: false,
    });
    const { item, location } = await roomWithItems(2);
    await assignInCharge(location.id, requester.id);
    notifications.notifyUsers.mockClear();

    const request = await requestWriteOff(
      location.id,
      item.id,
      1,
      requester.authId,
    );

    expect(notifications.notifyUsers).toHaveBeenCalledTimes(1);
    const createCall = notifications.notifyUsers.mock.calls[0] as [
      string[],
      NotificationType,
      string,
      string,
      Record<string, string>,
    ];
    expect(createCall[1]).toBe(NotificationType.InventoryWriteOffRequested);
    expect(createCall[0].sort()).toEqual([admin.id, accountant.id].sort());
    expect(createCall[0]).not.toContain(inactiveAccountant.id);
    expect(createCall[0]).not.toContain(requester.id);
    expect(createCall[4]).toEqual({
      writeOffRequestId: request.id,
      locationId: location.id,
      itemId: item.id,
    });

    notifications.notifyUsers.mockClear();
    await service.approveWriteOffRequest(request.id, {}, admin.authId);

    expect(notifications.notifyUsers).toHaveBeenCalledTimes(1);
    const decisionCall = notifications.notifyUsers.mock.calls[0] as [
      string[],
      NotificationType,
      string,
      string,
      Record<string, string>,
    ];
    expect(decisionCall[0]).toEqual([requester.id]);
    expect(decisionCall[1]).toBe(NotificationType.InventoryWriteOffDecided);
    expect(decisionCall[4]).toEqual({
      writeOffRequestId: request.id,
      status: WriteOffRequestStatus.Approved,
    });

    // Notification failure never undoes the create or the approval.
    const second = await roomWithItems(1);
    await assignInCharge(second.location.id, requester.id);
    notifications.notifyUsers.mockRejectedValueOnce(new Error('push down'));
    const created = await requestWriteOff(
      second.location.id,
      second.item.id,
      1,
      requester.authId,
    );
    expect(created.status).toBe(WriteOffRequestStatus.Pending);
    expect(logger.warn).toHaveBeenCalled();

    notifications.notifyUsers.mockRejectedValueOnce(new Error('push down'));
    const approved = await service.approveWriteOffRequest(
      created.id,
      {},
      admin.authId,
    );
    expect(approved.status).toBe(WriteOffRequestStatus.Approved);
    expect(await roomQuantity(second.location.id, second.item.id)).toBe(0);
    expect(logger.warn).toHaveBeenCalled();
  });

  it('filters approver requests by status and exposes requester/decider names', async () => {
    const requester = await seedUser({ role: 'Teacher', name: 'Requester' });
    const { item, location } = await roomWithItems(2);
    await assignInCharge(location.id, requester.id);
    const request = await requestWriteOff(
      location.id,
      item.id,
      1,
      requester.authId,
    );

    const pending = await service.listWriteOffRequests({
      status: WriteOffRequestStatus.Pending,
    });
    expect(pending.map((row) => row.id)).toEqual([request.id]);
    expect(pending[0].requestedBy).toEqual({
      id: requester.id,
      name: requester.name,
    });
    expect(pending[0].decidedBy).toBeNull();
    expect(
      await service.listWriteOffRequests({
        status: WriteOffRequestStatus.Approved,
      }),
    ).toEqual([]);
  });

  // ─────────────────────────── inventory fines ───────────────────────────

  it('carries the in-charge proposed fine through approval and creates it then', async () => {
    const requester = await seedUser({ role: 'Teacher', name: 'Requester' });
    const section = await seedSection();
    const student = await seedUser({
      role: 'Student',
      name: 'Ananya Rao',
      sectionId: section.id,
    });
    const { item, location } = await roomWithItems(2);
    await assignInCharge(location.id, requester.id);
    const request = await requestWriteOff(
      location.id,
      item.id,
      1,
      requester.authId,
      { fine: { studentId: student.id, amount: 250 } },
    );
    expect(request.proposedFine).toEqual({
      studentId: student.id,
      amount: 250,
      student: {
        userId: student.id,
        authId: student.authId,
        name: 'Ananya Rao',
        section: {
          id: section.id,
          name: '1-SCI-A',
          className: '1st PUC',
          academicYearLabel: '2026-27',
        },
      },
    });
    expect(
      await prisma.inventoryFine.count({
        where: { writeOffRequestId: request.id },
      }),
    ).toBe(0);
    notifications.notifyUsers.mockClear();

    const approved = await service.approveWriteOffRequest(
      request.id,
      { note: 'Confirmed' },
      admin.authId,
    );

    expect(approved.status).toBe(WriteOffRequestStatus.Approved);
    expect(approved.fines).toHaveLength(1);
    const fine = approved.fines[0];
    expect(fine).toMatchObject({
      writeOffRequestId: request.id,
      studentId: student.id,
      amount: 250,
      status: 'Pending',
      note: null,
      createdById: admin.id,
      settledById: null,
      settledAt: null,
      student: {
        id: student.id,
        authId: student.authId,
        name: 'Ananya Rao',
        section: {
          id: section.id,
          name: '1-SCI-A',
          className: '1st PUC',
          academicYearLabel: '2026-27',
        },
      },
      createdBy: { id: admin.id, name: admin.name },
      settledBy: null,
    });
    expect(await roomQuantity(location.id, item.id)).toBe(1);
    expect(
      await prisma.inventoryFine.count({
        where: { writeOffRequestId: request.id },
      }),
    ).toBe(1);

    const inChargeRequests = await service.listMyWriteOffRequests(
      requester.authId,
    );
    expect(inChargeRequests).toHaveLength(1);
    expect(inChargeRequests[0]).not.toHaveProperty('fines');
    expect(inChargeRequests[0].proposedFine).toEqual(request.proposedFine);

    const fineCall = notifications.notifyUsers.mock.calls.find(
      (call) => call[1] === NotificationType.InventoryFineAdded,
    );
    expect(fineCall?.[0]).toEqual([student.id]);
    expect(fineCall?.[4]).toEqual({
      inventoryFineId: fine.id,
      writeOffRequestId: request.id,
    });
    const decisionCall = notifications.notifyUsers.mock.calls.find(
      (call) => call[1] === NotificationType.InventoryWriteOffDecided,
    );
    expect(decisionCall?.[0]).toEqual([requester.id]);
  });

  it('rejects invalid proposed fine targets and rolls back approval when stock is short', async () => {
    const requester = await seedUser({ role: 'Teacher', name: 'Requester' });
    const student = await seedUser({ role: 'Student', name: 'Valid Student' });
    const inactiveStudent = await seedUser({
      role: 'Student',
      name: 'Inactive Student',
      isActive: false,
    });
    const teacher = await seedUser({ role: 'Teacher', name: 'Not Student' });
    const { item, location } = await roomWithItems(2);
    await assignInCharge(location.id, requester.id);

    await expect(
      requestWriteOff(location.id, item.id, 2, requester.authId, {
        fine: { studentId: teacher.id, amount: 50 },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      requestWriteOff(location.id, item.id, 2, requester.authId, {
        fine: { studentId: inactiveStudent.id, amount: 50 },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      requestWriteOff(location.id, item.id, 2, requester.authId, {
        fine: { studentId: 'missing-student', amount: 50 },
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      requestWriteOff(location.id, item.id, 2, requester.authId, {
        fine: { studentId: student.id, amount: 0 },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(await prisma.inventoryWriteOffRequest.count()).toBe(0);
    expect(
      await prisma.inventoryFine.count({
        where: { studentId: student.id },
      }),
    ).toBe(0);

    const request = await requestWriteOff(
      location.id,
      item.id,
      2,
      requester.authId,
      { fine: { studentId: student.id, amount: 100 } },
    );
    await service.writeOffFromLocation(
      location.id,
      {
        itemId: item.id,
        quantity: 1,
        note: 'Direct write-off',
        requestId: reqId(),
      },
      admin.authId,
    );
    await expect(
      service.approveWriteOffRequest(request.id, {}, admin.authId),
    ).rejects.toBeInstanceOf(ConflictException);

    const saved = await prisma.inventoryWriteOffRequest.findUniqueOrThrow({
      where: { id: request.id },
    });
    expect(saved.status).toBe(WriteOffRequestStatus.Pending);
    expect(saved.decidedAt).toBeNull();
    expect(
      await prisma.inventoryFine.count({
        where: { writeOffRequestId: request.id },
      }),
    ).toBe(0);
    expect(
      await prisma.inventoryTransaction.count({
        where: { requestId: `writeoff-request-${request.id}` },
      }),
    ).toBe(0);
  });

  it('creates only one non-waived fine for concurrent approval and add-fine attempts', async () => {
    const requester = await seedUser({ role: 'Teacher', name: 'Requester' });
    const studentA = await seedUser({ role: 'Student', name: 'Student A' });
    const studentB = await seedUser({ role: 'Student', name: 'Student B' });

    const first = await roomWithItems(1);
    await assignInCharge(first.location.id, requester.id);
    const approvalRequest = await requestWriteOff(
      first.location.id,
      first.item.id,
      1,
      requester.authId,
      { fine: { studentId: studentA.id, amount: 100 } },
    );
    const approvalResults = await Promise.allSettled([
      service.approveWriteOffRequest(approvalRequest.id, {}, admin.authId),
      service.approveWriteOffRequest(approvalRequest.id, {}, admin.authId),
    ]);
    expect(
      approvalResults.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const approvalRejected = approvalResults.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    expect(approvalRejected?.reason).toBeInstanceOf(ConflictException);
    expect(
      await prisma.inventoryFine.count({
        where: { writeOffRequestId: approvalRequest.id },
      }),
    ).toBe(1);

    const second = await roomWithItems(1);
    await assignInCharge(second.location.id, requester.id);
    const addRequest = await requestWriteOff(
      second.location.id,
      second.item.id,
      1,
      requester.authId,
    );
    await expect(
      service.addFineToWriteOffRequest(
        addRequest.id,
        { studentId: studentA.id, amount: 50 },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await service.approveWriteOffRequest(addRequest.id, {}, admin.authId);

    const addResults = await Promise.allSettled([
      service.addFineToWriteOffRequest(
        addRequest.id,
        { studentId: studentA.id, amount: 75 },
        admin.authId,
      ),
      service.addFineToWriteOffRequest(
        addRequest.id,
        { studentId: studentB.id, amount: 80 },
        admin.authId,
      ),
    ]);
    expect(
      addResults.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const addRejected = addResults.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    expect(addRejected?.reason).toBeInstanceOf(ConflictException);
    expect(
      await prisma.inventoryFine.count({
        where: { writeOffRequestId: addRequest.id },
      }),
    ).toBe(1);
    expect(
      await prisma.inventoryFine.count({
        where: {
          writeOffRequestId: addRequest.id,
          status: { not: 'Waived' },
        },
      }),
    ).toBe(1);

    await expect(
      service.addFineToWriteOffRequest(
        addRequest.id,
        { studentId: studentA.id, amount: 0 },
        admin.authId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      prisma.inventoryFine.create({
        data: {
          writeOffRequestId: addRequest.id,
          studentId: studentA.id,
          amount: 0,
          createdById: admin.id,
        },
      }),
    ).rejects.toThrow();
  });

  it('keeps a waived fine as history and lets another student be fined, including concurrent attempts', async () => {
    const requester = await seedUser({ role: 'Teacher', name: 'Requester' });
    const studentA = await seedUser({ role: 'Student', name: 'First Student' });
    const studentB = await seedUser({
      role: 'Student',
      name: 'Second Student',
    });
    const { item, location } = await roomWithItems(1);
    await assignInCharge(location.id, requester.id);
    const request = await requestWriteOff(
      location.id,
      item.id,
      1,
      requester.authId,
      { fine: { studentId: studentA.id, amount: 120 } },
    );
    const approved = await service.approveWriteOffRequest(
      request.id,
      {},
      admin.authId,
    );
    const fineA = approved.fines[0];
    expect(fineA?.status).toBe('Pending');

    await expect(
      service.waiveFine(fineA.id, { note: '   ' }, admin.authId),
    ).rejects.toBeInstanceOf(BadRequestException);
    const waived = await service.waiveFine(
      fineA.id,
      { note: 'Item was found' },
      admin.authId,
    );
    expect(waived).toMatchObject({
      status: 'Waived',
      note: 'Item was found',
      settledBy: { id: admin.id, name: admin.name },
    });
    expect(waived.settledAt).toBeTruthy();

    const historyOnly = await service.listFines();
    expect(historyOnly.items.map((fine) => fine.id)).toContain(fineA.id);
    expect(historyOnly.totalDue).toBe(0);
    const afterWaive = await service.listWriteOffRequests({
      status: WriteOffRequestStatus.Approved,
    });
    expect(afterWaive[0]?.fines.map((fine) => fine.status)).toEqual(['Waived']);

    const concurrent = await Promise.allSettled([
      service.addFineToWriteOffRequest(
        request.id,
        { studentId: studentB.id, amount: 180 },
        admin.authId,
      ),
      service.addFineToWriteOffRequest(
        request.id,
        { studentId: studentB.id, amount: 180 },
        admin.authId,
      ),
    ]);
    expect(
      concurrent.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const rejected = concurrent.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    expect(rejected?.reason).toBeInstanceOf(ConflictException);

    const stored = await prisma.inventoryFine.findMany({
      where: { writeOffRequestId: request.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(stored).toHaveLength(2);
    expect(stored.filter((fine) => fine.status !== 'Waived')).toHaveLength(1);
    const active = stored.find((fine) => fine.status !== 'Waived');
    expect(active).toMatchObject({
      studentId: studentB.id,
      amount: 180,
      status: 'Pending',
    });

    const allFines = await service.listFines();
    expect(allFines.items).toHaveLength(2);
    expect(allFines.totalDue).toBe(180);
    const requestView = await service.listWriteOffRequests({
      status: WriteOffRequestStatus.Approved,
    });
    expect(requestView[0]?.fines).toHaveLength(2);
    expect(
      requestView[0]?.fines.some(
        (fine) => fine.status === 'Waived' && fine.studentId === studentA.id,
      ),
    ).toBe(true);
  });

  it('lets only one of concurrent pay and waive settle a pending fine', async () => {
    const requester = await seedUser({ role: 'Teacher', name: 'Requester' });
    const student = await seedUser({ role: 'Student', name: 'Student' });
    const { item, location } = await roomWithItems(1);
    await assignInCharge(location.id, requester.id);
    const request = await requestWriteOff(
      location.id,
      item.id,
      1,
      requester.authId,
      { fine: { studentId: student.id, amount: 150 } },
    );
    const approved = await service.approveWriteOffRequest(
      request.id,
      {},
      admin.authId,
    );
    const fine = approved.fines[0];
    expect(fine).toBeDefined();

    await expect(
      service.waiveFine(fine.id, { note: '   ' }, admin.authId),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(
      (await prisma.inventoryFine.findUniqueOrThrow({ where: { id: fine.id } }))
        .status,
    ).toBe('Pending');

    const results = await Promise.allSettled([
      service.payFine(fine.id, {}, admin.authId),
      service.waiveFine(fine.id, { note: 'Hardship' }, admin.authId),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const rejected = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    expect(rejected?.reason).toBeInstanceOf(ConflictException);

    const saved = await prisma.inventoryFine.findUniqueOrThrow({
      where: { id: fine.id },
    });
    expect(['Paid', 'Waived']).toContain(saved.status);
    expect(saved.settledById).toBe(admin.id);
    expect(saved.settledAt).toBeTruthy();
    if (saved.status === 'Waived') {
      expect(saved.note).toBe('Hardship');
    } else {
      expect(saved.note).toBeNull();
    }

    await expect(
      service.payFine(fine.id, {}, admin.authId),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.waiveFine(fine.id, { note: 'Again' }, admin.authId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('shows each student only their own fines and denies staff use of my-fines', async () => {
    const requester = await seedUser({ role: 'Teacher', name: 'Requester' });
    const studentA = await seedUser({ role: 'Student', name: 'Student A' });
    const studentB = await seedUser({ role: 'Student', name: 'Student B' });

    const first = await roomWithItems(1, { name: 'Lab One' });
    await assignInCharge(first.location.id, requester.id);
    const requestA = await requestWriteOff(
      first.location.id,
      first.item.id,
      1,
      requester.authId,
      { fine: { studentId: studentA.id, amount: 100 } },
    );
    const approvedA = await service.approveWriteOffRequest(
      requestA.id,
      {},
      admin.authId,
    );
    const fineA = approvedA.fines[0];

    const second = await roomWithItems(1, { name: 'Lab Two' });
    await assignInCharge(second.location.id, requester.id);
    const requestB = await requestWriteOff(
      second.location.id,
      second.item.id,
      1,
      requester.authId,
      { fine: { studentId: studentB.id, amount: 200 } },
    );
    const approvedB = await service.approveWriteOffRequest(
      requestB.id,
      {},
      admin.authId,
    );
    const fineB = approvedB.fines[0];

    const mineA = await service.listMyFines(studentA.authId);
    expect(mineA.totalDue).toBe(100);
    expect(mineA.items.map((fine) => fine.id)).toEqual([fineA.id]);
    expect(mineA.items[0]).toMatchObject({
      amount: 100,
      status: 'Pending',
      writeOffRequest: {
        id: requestA.id,
        quantity: 1,
        item: { name: first.item.name },
        location: { id: first.location.id, name: 'Lab One' },
      },
    });

    const mineB = await service.listMyFines(studentB.authId);
    expect(mineB.totalDue).toBe(200);
    expect(mineB.items.map((fine) => fine.id)).toEqual([fineB.id]);

    await expect(service.listMyFines(admin.authId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.listMyFines(requester.authId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('searches only active students with class context for fine confirmation', async () => {
    const section = await seedSection({
      year: '2026-27',
      className: '1st PUC',
      name: '1-SCI-A',
    });
    const active = await seedUser({
      role: 'Student',
      name: 'Ananya Rao',
      sectionId: section.id,
    });
    await seedUser({
      role: 'Student',
      name: 'Inactive Ananya',
      isActive: false,
      sectionId: section.id,
    });
    await seedUser({ role: 'Teacher', name: 'Ananya Teacher' });

    expect(await service.searchStudents({ search: 'ananya' })).toEqual([
      {
        userId: active.id,
        authId: active.authId,
        name: 'Ananya Rao',
        section: {
          id: section.id,
          name: '1-SCI-A',
          className: '1st PUC',
          academicYearLabel: '2026-27',
        },
      },
    ]);
    expect(
      (await service.searchStudents({ search: active.authId })).map(
        (student) => student.userId,
      ),
    ).toEqual([active.id]);
    expect(await service.searchStudents({ search: 'no-such-student' })).toEqual(
      [],
    );
  });

  it('does not roll back a fine when the student notification fails', async () => {
    const requester = await seedUser({ role: 'Teacher', name: 'Requester' });
    const student = await seedUser({ role: 'Student', name: 'Student' });
    const { item, location } = await roomWithItems(1);
    await assignInCharge(location.id, requester.id);
    const request = await requestWriteOff(
      location.id,
      item.id,
      1,
      requester.authId,
      { fine: { studentId: student.id, amount: 90 } },
    );
    notifications.notifyUsers.mockImplementation((...args: unknown[]) => {
      if (args[1] === NotificationType.InventoryFineAdded) {
        return Promise.reject(new Error('push down'));
      }
      return Promise.resolve();
    });

    const approved = await service.approveWriteOffRequest(
      request.id,
      {},
      admin.authId,
    );
    expect(approved.status).toBe(WriteOffRequestStatus.Approved);
    expect(approved.fines).toHaveLength(1);
    expect(
      await prisma.inventoryFine.count({
        where: { writeOffRequestId: request.id },
      }),
    ).toBe(1);
    expect(logger.warn).toHaveBeenCalled();
  });
});
