import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  InventoryLocationType,
  InventoryTransactionType,
  NotificationType,
  Prisma,
  WriteOffRequestStatus,
} from '@/generated/prisma';
import { LoggerService } from '@/logger/logger.service';
import { NotificationService } from '@/notification/notification.service';
import { PrismaService } from '@/prisma/prisma.service';
import { ProfileRedisService } from '@/redis/redis.service';
import type { UserRef } from '@/auth/types/auth-user.type';
import { resolveAuthIdentity } from '@/common/utils/auth-identity.util';
import { profileCacheKey } from '@/common/utils/cache-keys';
import { istDateEndExclusive, istDateStart } from './inventory-date.util';
import type {
  AdjustInventoryDto,
  ApproveWriteOffRequestDto,
  CreateInventoryCategoryDto,
  CreateInventoryFineDto,
  CreateInventoryItemDto,
  CreateInventoryLocationDto,
  CreateWriteOffRequestDto,
  InventoryFineQueryDto,
  InventoryItemQueryDto,
  InventoryStudentQueryDto,
  InventorySummaryQueryDto,
  InventoryTransactionQueryDto,
  IssueInventoryDto,
  MoveFromLocationDto,
  PayInventoryFineDto,
  PlaceInLocationInventoryDto,
  PurchaseInventoryDto,
  RejectWriteOffRequestDto,
  ReturnInventoryDto,
  SendBackFromLocationDto,
  SetAccountantDto,
  SetLocationInChargeDto,
  UpdateInventoryCategoryDto,
  UpdateInventoryItemDto,
  UpdateInventoryLocationDto,
  WaiveInventoryFineDto,
  WriteOffFromLocationDto,
  WriteOffInventoryDto,
  WriteOffRequestQueryDto,
} from './dto';

const itemInclude = {
  category: { select: { id: true, name: true } },
} satisfies Prisma.InventoryItemInclude;

type ItemRow = Prisma.InventoryItemGetPayload<{
  include: typeof itemInclude;
}>;

const transactionInclude = {
  item: {
    select: { id: true, name: true, unit: true, isReturnable: true },
  },
  issuedTo: {
    select: { id: true, details: { select: { name: true } } },
  },
  location: {
    select: { id: true, name: true, type: true },
  },
  recordedBy: {
    select: { id: true, details: { select: { name: true } } },
  },
  issue: { select: { id: true, createdAt: true } },
} satisfies Prisma.InventoryTransactionInclude;

type TransactionRow = Prisma.InventoryTransactionGetPayload<{
  include: typeof transactionInclude;
}>;

const fineStudentSelect = {
  id: true,
  details: { select: { name: true } },
  auth: { select: { authId: true } },
  section: {
    select: {
      id: true,
      name: true,
      class: { select: { name: true } },
      academicYear: { select: { label: true } },
    },
  },
} satisfies Prisma.UserSelect;

const fineInclude = {
  student: { select: fineStudentSelect },
  createdBy: {
    select: { id: true, details: { select: { name: true } } },
  },
  settledBy: {
    select: { id: true, details: { select: { name: true } } },
  },
} satisfies Prisma.InventoryFineInclude;

const fineRequestSelect = {
  id: true,
  quantity: true,
  reason: true,
  status: true,
  item: { select: { id: true, name: true, unit: true } },
  location: { select: { id: true, name: true, type: true } },
} satisfies Prisma.InventoryWriteOffRequestSelect;

const staffFineInclude = {
  ...fineInclude,
  writeOffRequest: { select: fineRequestSelect },
} satisfies Prisma.InventoryFineInclude;

type FineRow = Prisma.InventoryFineGetPayload<{
  include: typeof fineInclude;
}>;

type StaffFineRow = Prisma.InventoryFineGetPayload<{
  include: typeof staffFineInclude;
}>;

const writeOffRequestInclude = {
  location: { select: { id: true, name: true, type: true } },
  item: { select: { id: true, name: true, unit: true } },
  requestedBy: {
    select: { id: true, details: { select: { name: true } } },
  },
  decidedBy: {
    select: { id: true, details: { select: { name: true } } },
  },
  fineStudent: { select: fineStudentSelect },
  fines: {
    include: fineInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  },
} satisfies Prisma.InventoryWriteOffRequestInclude;

type WriteOffRequestRow = Prisma.InventoryWriteOffRequestGetPayload<{
  include: typeof writeOffRequestInclude;
}>;

type StockRow = {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  reorderLevel: number;
};

type IssueUpdateRow = {
  id: string;
  itemId: string;
  delta: number;
  returnedQuantity: number;
  locationId: string | null;
};

type IssueConsumptionAllocation = {
  issueId: string;
  quantity: number;
};

type LocationLockRow = {
  id: string;
  name: string;
  type: InventoryLocationType;
  isActive: boolean;
  inChargeId: string | null;
};

type LocationSummaryRow = {
  id: string;
  name: string;
  type: InventoryLocationType;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  inChargeId: string | null;
  inChargeName: string | null;
  itemCount: number;
  totalUnits: number;
};

type LocationSummary = Omit<
  LocationSummaryRow,
  'inChargeId' | 'inChargeName'
> & {
  inCharge: { id: string; name: string | null } | null;
};

type InChargeRoomItem = {
  itemId: string;
  name: string;
  unit: string;
  quantity: number;
};

type InChargeRoom = {
  id: string;
  name: string;
  type: InventoryLocationType;
  isActive: boolean;
  itemCount: number;
  totalUnits: number;
  items: InChargeRoomItem[];
};

type WriteOffRequestLockRow = {
  id: string;
  locationId: string;
  itemId: string;
  quantity: number;
  reason: string;
  status: WriteOffRequestStatus;
  requestedById: string;
  requestId: string;
  fineStudentId: string | null;
  fineAmount: number | null;
};

type LocationHoldingRow = {
  itemId: string;
  name: string;
  unit: string;
  isReturnable: boolean;
  quantity: number;
  categoryId: string | null;
  categoryName: string | null;
};

type LowStockCrossing = {
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  reorderLevel: number;
};

type ActionResult = {
  rows: TransactionRow[];
  lowStock: LowStockCrossing | null;
};

type ActingUser = {
  userId: string;
  role: string;
  isActive: boolean;
};

type IdClient = Pick<
  Prisma.TransactionClient,
  '$queryRaw' | 'inventoryTransaction' | 'inventoryItem'
>;

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly notifications: NotificationService,
    private readonly profileRedis: ProfileRedisService,
  ) {}

  // ───────────────────────────── helpers ─────────────────────────────

  private async resolveActingUser(userRef: UserRef): Promise<ActingUser> {
    const identity = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );
    return {
      userId: identity.userId,
      role: identity.role,
      isActive: identity.isActive,
    };
  }

  private isUniqueError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    );
  }

  private isForeignKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'P2003'
    );
  }

  private optionalText(value: string | null | undefined): string | null {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  }

  private requiredNote(value: string | null | undefined): string {
    const note = this.optionalText(value);
    if (!note) throw new BadRequestException('A note is required');
    return note;
  }

  private assertValidDateRange(from?: string, to?: string): void {
    if (from && to && from > to) {
      throw new BadRequestException('from must not be after to');
    }
  }

  private requestFingerprint(value: Record<string, unknown>): string {
    return JSON.stringify(value);
  }

  private assertFingerprintMatches(
    rows: TransactionRow[],
    fingerprint: string,
  ): void {
    if (
      rows.length > 0 &&
      rows.some((row) => row.requestFingerprint !== fingerprint)
    ) {
      throw new ConflictException(
        'requestId has already been used for a different request',
      );
    }
  }

  private toItemView(item: ItemRow, totalOwned = item.quantity) {
    return {
      ...item,
      totalOwned,
      isLowStock: item.quantity <= item.reorderLevel,
    };
  }

  private toTransactionView(row: TransactionRow) {
    return {
      ...row,
      remainingQuantity:
        row.type === 'Issue' ? -row.delta - row.returnedQuantity : null,
    };
  }

  private toFineView(row: FineRow) {
    return {
      id: row.id,
      writeOffRequestId: row.writeOffRequestId,
      studentId: row.studentId,
      amount: row.amount,
      status: row.status,
      note: row.note,
      createdById: row.createdById,
      settledById: row.settledById,
      settledAt: row.settledAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      student: {
        id: row.student.id,
        authId: row.student.auth?.authId ?? null,
        name: row.student.details?.name ?? null,
        section: row.student.section
          ? {
              id: row.student.section.id,
              name: row.student.section.name,
              className: row.student.section.class.name,
              academicYearLabel: row.student.section.academicYear.label,
            }
          : null,
      },
      createdBy: {
        id: row.createdBy.id,
        name: row.createdBy.details?.name ?? null,
      },
      settledBy: row.settledBy
        ? {
            id: row.settledBy.id,
            name: row.settledBy.details?.name ?? null,
          }
        : null,
    };
  }

  private toStaffFineView(row: StaffFineRow) {
    return {
      ...this.toFineView(row),
      writeOffRequest: row.writeOffRequest,
    };
  }

  private toMyFineView(row: StaffFineRow) {
    return {
      id: row.id,
      writeOffRequestId: row.writeOffRequestId,
      amount: row.amount,
      status: row.status,
      note: row.note,
      settledAt: row.settledAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      writeOffRequest: row.writeOffRequest,
    };
  }

  private async findRowsByRequestId(
    client: IdClient,
    requestId: string,
  ): Promise<TransactionRow[]> {
    return client.inventoryTransaction.findMany({
      where: { requestId },
      include: transactionInclude,
      orderBy: { actionIndex: 'asc' },
    });
  }

  private async duplicateResultIfExists(
    tx: Prisma.TransactionClient,
    requestId: string,
    fingerprint: string,
  ): Promise<ActionResult | null> {
    const duplicate = await this.findRowsByRequestId(tx, requestId);
    if (duplicate.length === 0) return null;
    this.assertFingerprintMatches(duplicate, fingerprint);
    return { rows: duplicate, lowStock: null };
  }

  private async incrementStock(
    tx: Prisma.TransactionClient,
    itemId: string,
    amount: number,
    requireActive: boolean,
  ): Promise<StockRow | null> {
    const rows = await tx.$queryRaw<StockRow[]>(Prisma.sql`
      UPDATE "InventoryItem"
      SET "quantity" = "quantity" + ${amount},
          "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" = ${itemId}
      ${requireActive ? Prisma.sql`AND "isActive" = true` : Prisma.empty}
      RETURNING "id", "name", "unit", "quantity", "reorderLevel"
    `);
    return rows[0] ?? null;
  }

  /**
   * Conditional decrement shared by issues, write-offs and negative
   * adjustments. The database decides whether enough stock remains; no
   * read-check-then-write path exists.
   */
  private async decrementStock(
    tx: Prisma.TransactionClient,
    itemId: string,
    amount: number,
    requireActive: boolean,
  ): Promise<StockRow | null> {
    const rows = await tx.$queryRaw<StockRow[]>(Prisma.sql`
      UPDATE "InventoryItem"
      SET "quantity" = "quantity" - ${amount},
          "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" = ${itemId}
        AND "quantity" >= ${amount}
      ${requireActive ? Prisma.sql`AND "isActive" = true` : Prisma.empty}
      RETURNING "id", "name", "unit", "quantity", "reorderLevel"
    `);
    return rows[0] ?? null;
  }

  private crossingFor(
    stock: StockRow,
    amount: number,
  ): LowStockCrossing | null {
    const previous = stock.quantity + amount;
    if (previous > stock.reorderLevel && stock.quantity <= stock.reorderLevel) {
      return {
        itemId: stock.id,
        itemName: stock.name,
        unit: stock.unit,
        quantity: stock.quantity,
        reorderLevel: stock.reorderLevel,
      };
    }
    return null;
  }

  private async throwDecrementFailure(
    tx: Prisma.TransactionClient,
    itemId: string,
    quantity: number,
    requireActive: boolean,
  ): Promise<never> {
    const item = await tx.inventoryItem.findUnique({
      where: { id: itemId },
      select: { id: true, isActive: true, quantity: true },
    });
    if (!item) throw new NotFoundException('Item not found');
    if (requireActive && !item.isActive) {
      throw new BadRequestException('Inactive items cannot be issued');
    }
    if (item.quantity < quantity) {
      throw new ConflictException('Insufficient stock');
    }
    throw new ConflictException('Stock changed while recording this entry');
  }

  private async notifyLowStock(event: LowStockCrossing): Promise<void> {
    try {
      const recipients = await this.prisma.user.findMany({
        where: {
          isActive: true,
          OR: [{ role: 'Admin' }, { role: 'Teacher', isAccountant: true }],
        },
        select: { id: true },
      });
      const ids = recipients.map((row) => row.id);
      if (ids.length === 0) return;

      await this.notifications.notifyUsers(
        ids,
        NotificationType.InventoryLowStock,
        'Inventory low stock',
        `"${event.itemName}" is down to ${event.quantity} ${event.unit} (reorder level ${event.reorderLevel}).`,
        { itemId: event.itemId },
      );
    } catch (err) {
      // A notification failure must never turn a committed stock move into an error.
      this.logger.warn(
        `[inventory] low-stock notification failed item=${event.itemId}: ${String(err)}`,
      );
    }
  }

  /**
   * Runs one inventory action with requestId idempotency.
   *
   * A requestId identifies an action that may create several ledger rows (for
   * example a move creates Returns plus an Issue). Those rows share the id and
   * are distinct by actionIndex. Reusing an id for another action, item or
   * quantity is a 409, not an accidental replay.
   */
  private async executeLedgerAction(
    requestId: string,
    fingerprint: string,
    work: (tx: Prisma.TransactionClient) => Promise<ActionResult>,
  ): Promise<TransactionRow[]> {
    const existing = await this.findRowsByRequestId(this.prisma, requestId);
    if (existing.length > 0) {
      this.assertFingerprintMatches(existing, fingerprint);
      return existing;
    }

    let result: ActionResult;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const duplicate = await this.findRowsByRequestId(tx, requestId);
        if (duplicate.length > 0) {
          this.assertFingerprintMatches(duplicate, fingerprint);
          return { rows: duplicate, lowStock: null };
        }
        return work(tx);
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        const original = await this.findRowsByRequestId(this.prisma, requestId);
        if (original.length > 0) {
          this.assertFingerprintMatches(original, fingerprint);
          return original;
        }
        throw new ConflictException('requestId has already been used');
      }
      throw err;
    }

    if (result.lowStock) {
      await this.notifyLowStock(result.lowStock);
    }
    return result.rows;
  }

  /**
   * Serialises room mutations and deactivation by taking a row lock on every
   * touched location in deterministic id order.
   */
  private async lockLocations(
    tx: Prisma.TransactionClient,
    locationIds: string[],
  ): Promise<Map<string, LocationLockRow>> {
    const sorted = [...new Set(locationIds)].sort();
    const locked = new Map<string, LocationLockRow>();
    for (const id of sorted) {
      const rows = await tx.$queryRaw<LocationLockRow[]>(Prisma.sql`
        SELECT "id", "name", "type", "isActive", "inChargeId"
        FROM "InventoryLocation"
        WHERE "id" = ${id}
        FOR UPDATE
      `);
      if (rows[0]) locked.set(id, rows[0]);
    }
    return locked;
  }

  private async roomHeldQuantity(
    tx: Prisma.TransactionClient,
    locationId: string,
    itemId?: string,
  ): Promise<number> {
    const rows = await tx.$queryRaw<Array<{ quantity: number }>>(Prisma.sql`
      SELECT COALESCE(SUM(-"delta" - "returnedQuantity"), 0)::int AS "quantity"
      FROM "InventoryTransaction"
      WHERE "type" = 'Issue'::"InventoryTransactionType"
        AND "locationId" = ${locationId}
        ${itemId ? Prisma.sql`AND "itemId" = ${itemId}` : Prisma.empty}
    `);
    return rows[0]?.quantity ?? 0;
  }

  /**
   * Consumes the oldest outstanding Issue rows for an item in one location.
   * Callers must already hold that location's row lock. Each Issue row update
   * is conditional, so a concurrent ordinary return cannot be over-consumed.
   */
  private async consumeRoomIssues(
    tx: Prisma.TransactionClient,
    locationId: string,
    itemId: string,
    quantity: number,
  ): Promise<{
    allocations: IssueConsumptionAllocation[];
    remaining: number;
  }> {
    const issues = await tx.$queryRaw<
      Array<{ id: string; delta: number; returnedQuantity: number }>
    >(Prisma.sql`
      SELECT "id", "delta", "returnedQuantity"
      FROM "InventoryTransaction"
      WHERE "type" = 'Issue'::"InventoryTransactionType"
        AND "locationId" = ${locationId}
        AND "itemId" = ${itemId}
        AND "returnedQuantity" < -"delta"
      ORDER BY "createdAt" ASC, "id" ASC
      FOR UPDATE
    `);

    const available = issues.reduce(
      (total, issue) => total + (-issue.delta - issue.returnedQuantity),
      0,
    );
    if (available < quantity) {
      return { allocations: [], remaining: quantity };
    }

    let remaining = quantity;
    const allocations: IssueConsumptionAllocation[] = [];
    for (const issue of issues) {
      if (remaining <= 0) break;
      const issueAvailable = -issue.delta - issue.returnedQuantity;
      const take = Math.min(issueAvailable, remaining);
      const updated = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        UPDATE "InventoryTransaction"
        SET "returnedQuantity" = "returnedQuantity" + ${take},
            "updatedAt" = CURRENT_TIMESTAMP
        WHERE "id" = ${issue.id}
          AND "returnedQuantity" + ${take} <= -"delta"
        RETURNING "id"
      `);
      if (updated.length === 0) {
        // Roll back the whole action rather than partially consume an issue.
        throw new ConflictException('Room stock changed; retry');
      }
      allocations.push({ issueId: issue.id, quantity: take });
      remaining -= take;
    }

    return { allocations, remaining };
  }

  private async recordIssue(
    tx: Prisma.TransactionClient,
    params: {
      actor: ActingUser;
      itemId: string;
      quantity: number;
      issuedToId: string | null;
      locationId: string | null;
      note: string | null;
      requestId: string;
      fingerprint: string;
    },
  ): Promise<ActionResult> {
    const { issuedToId, locationId, itemId, quantity } = params;
    if (!issuedToId && !locationId) {
      throw new BadRequestException('issuedToId or locationId is required');
    }

    if (issuedToId) {
      const target = await tx.user.findUnique({
        where: { id: issuedToId },
        select: { id: true, role: true, isActive: true },
      });
      if (
        !target ||
        !target.isActive ||
        (target.role !== 'Teacher' && target.role !== 'Admin')
      ) {
        throw new BadRequestException(
          'issuedToId must be an active teacher or admin',
        );
      }
    }

    if (locationId) {
      const locations = await this.lockLocations(tx, [locationId]);
      const location = locations.get(locationId);
      if (!location) throw new NotFoundException('Location not found');
      if (!location.isActive) {
        throw new BadRequestException('Location is inactive');
      }
    }

    const item = await tx.inventoryItem.findUnique({
      where: { id: itemId },
      select: { id: true, isReturnable: true },
    });
    if (!item) throw new NotFoundException('Item not found');
    if (locationId && !item.isReturnable) {
      throw new BadRequestException(
        'Only returnable items can be issued to a location',
      );
    }

    const stock = await this.decrementStock(tx, itemId, quantity, true);
    if (!stock) {
      const duplicate = await this.duplicateResultIfExists(
        tx,
        params.requestId,
        params.fingerprint,
      );
      if (duplicate) return duplicate;
      return this.throwDecrementFailure(tx, itemId, quantity, true);
    }

    const row = await tx.inventoryTransaction.create({
      data: {
        itemId,
        type: InventoryTransactionType.Issue,
        delta: -quantity,
        issuedToId,
        locationId,
        note: params.note,
        recordedById: params.actor.userId,
        requestId: params.requestId,
        actionIndex: 0,
        requestFingerprint: params.fingerprint,
      },
      include: transactionInclude,
    });
    return { rows: [row], lowStock: this.crossingFor(stock, quantity) };
  }

  // ───────────────────────── accountants / staff ─────────────────────────

  async setAccountant(
    userId: string,
    dto: SetAccountantDto,
  ): Promise<{ userId: string; isAccountant: boolean }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        isActive: true,
        auth: { select: { authId: true } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.role !== 'Teacher' || !user.isActive) {
      throw new BadRequestException(
        'Only an active teacher can be made an accountant',
      );
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { isAccountant: dto.isAccountant },
    });

    if (user.auth) {
      await this.profileRedis.del(profileCacheKey(user.auth.authId));
    }

    return { userId, isAccountant: dto.isAccountant };
  }

  async setLocationInCharge(locationId: string, dto: SetLocationInChargeDto) {
    const location = await this.prisma.inventoryLocation.findUnique({
      where: { id: locationId },
      select: {
        id: true,
        inChargeId: true,
        inCharge: { select: { auth: { select: { authId: true } } } },
      },
    });
    if (!location) throw new NotFoundException('Location not found');

    let newAuthId: string | null = null;
    if (dto.inChargeId !== null) {
      const teacher = await this.prisma.user.findUnique({
        where: { id: dto.inChargeId },
        select: {
          id: true,
          role: true,
          isActive: true,
          auth: { select: { authId: true } },
        },
      });
      if (!teacher) throw new NotFoundException('User not found');
      if (teacher.role !== 'Teacher' || !teacher.isActive) {
        throw new BadRequestException(
          'Only an active teacher can be in charge of a room',
        );
      }
      newAuthId = teacher.auth?.authId ?? null;
    }

    if (location.inChargeId !== dto.inChargeId) {
      await this.prisma.inventoryLocation.update({
        where: { id: locationId },
        data: { inChargeId: dto.inChargeId },
      });
    }

    const oldAuthId = location.inCharge?.auth?.authId ?? null;
    const authIds = new Set(
      [oldAuthId, newAuthId].filter((value): value is string => !!value),
    );
    for (const authId of authIds) {
      await this.profileRedis.del(profileCacheKey(authId));
    }

    return this.getLocation(locationId);
  }

  async listStaff(): Promise<Array<{ id: string; name: string | null }>> {
    const rows = await this.prisma.user.findMany({
      where: { isActive: true, role: { in: ['Teacher', 'Admin'] } },
      select: { id: true, details: { select: { name: true } } },
    });
    return rows
      .map((row) => ({ id: row.id, name: row.details?.name ?? null }))
      .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
  }

  // ───────────────────────────── locations ─────────────────────────────

  private async listLocationSummaries(
    client: IdClient,
    id?: string,
  ): Promise<LocationSummary[]> {
    const rows = await client.$queryRaw<LocationSummaryRow[]>(Prisma.sql`
      SELECT
        l."id",
        l."name",
        l."type",
        l."isActive",
        l."createdAt",
        l."updatedAt",
        l."inChargeId",
        pd."name" AS "inChargeName",
        COALESCE(h."itemCount", 0)::int AS "itemCount",
        COALESCE(h."totalUnits", 0)::int AS "totalUnits"
      FROM "InventoryLocation" l
      LEFT JOIN "User" ic ON ic."id" = l."inChargeId"
      LEFT JOIN "PersonalDetails" pd ON pd."userId" = ic."id"
      LEFT JOIN (
        SELECT
          "locationId",
          COUNT(DISTINCT "itemId")::int AS "itemCount",
          SUM(-"delta" - "returnedQuantity")::int AS "totalUnits"
        FROM "InventoryTransaction"
        WHERE "type" = 'Issue'::"InventoryTransactionType"
          AND "locationId" IS NOT NULL
        GROUP BY "locationId"
        HAVING SUM(-"delta" - "returnedQuantity") > 0
      ) h ON h."locationId" = l."id"
      ${id ? Prisma.sql`WHERE l."id" = ${id}` : Prisma.empty}
      ORDER BY l."name" ASC, l."id" ASC
    `);
    return rows.map((row) => {
      const { inChargeId, inChargeName, ...summary } = row;
      return {
        ...summary,
        inCharge: inChargeId ? { id: inChargeId, name: inChargeName } : null,
      };
    });
  }

  async listLocations() {
    return this.listLocationSummaries(this.prisma);
  }

  async getLocation(id: string) {
    const summaries = await this.listLocationSummaries(this.prisma, id);
    const location = summaries[0];
    if (!location) throw new NotFoundException('Location not found');

    const holdings = await this.prisma.$queryRaw<LocationHoldingRow[]>(
      Prisma.sql`
        SELECT
          t."itemId" AS "itemId",
          i."name",
          i."unit",
          i."isReturnable",
          (-SUM(t."delta") - SUM(t."returnedQuantity"))::int AS "quantity",
          c."id" AS "categoryId",
          c."name" AS "categoryName"
        FROM "InventoryTransaction" t
        JOIN "InventoryItem" i ON i."id" = t."itemId"
        LEFT JOIN "InventoryCategory" c ON c."id" = i."categoryId"
        WHERE t."type" = 'Issue'::"InventoryTransactionType"
          AND t."locationId" = ${id}
        GROUP BY t."itemId", i."name", i."unit", i."isReturnable", c."id", c."name"
        HAVING (-SUM(t."delta") - SUM(t."returnedQuantity")) > 0
        ORDER BY i."name" ASC, t."itemId" ASC
      `,
    );

    return {
      ...location,
      items: holdings.map((row) => ({
        itemId: row.itemId,
        name: row.name,
        unit: row.unit,
        isReturnable: row.isReturnable,
        quantity: row.quantity,
        category:
          row.categoryId && row.categoryName
            ? { id: row.categoryId, name: row.categoryName }
            : null,
      })),
    };
  }

  async createLocation(dto: CreateInventoryLocationDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Location name is required');
    try {
      const created = await this.prisma.inventoryLocation.create({
        data: { name, type: dto.type },
        select: { id: true },
      });
      return this.getLocation(created.id);
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Location name already exists');
      }
      throw err;
    }
  }

  async updateLocation(id: string, dto: UpdateInventoryLocationDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Location name is required');
    const existing = await this.prisma.inventoryLocation.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Location not found');
    try {
      await this.prisma.inventoryLocation.update({
        where: { id },
        data: { name },
      });
      return this.getLocation(id);
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Location name already exists');
      }
      throw err;
    }
  }

  async deactivateLocation(id: string) {
    await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockLocations(tx, [id]);
      const location = locked.get(id);
      if (!location) throw new NotFoundException('Location not found');
      const pendingRequests = await tx.inventoryWriteOffRequest.count({
        where: { locationId: id, status: WriteOffRequestStatus.Pending },
      });
      if (pendingRequests > 0) {
        throw new ConflictException(
          'Location has pending write-off requests; decide them before deactivating',
        );
      }
      const held = await this.roomHeldQuantity(tx, id);
      if (held > 0) {
        throw new ConflictException(
          'Location still holds items; return, move or write them off before deactivating',
        );
      }
      if (location.isActive) {
        await tx.inventoryLocation.update({
          where: { id },
          data: { isActive: false },
        });
      }
    });
    return this.getLocation(id);
  }

  async reactivateLocation(id: string) {
    const existing = await this.prisma.inventoryLocation.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Location not found');
    await this.prisma.inventoryLocation.update({
      where: { id },
      data: { isActive: true },
    });
    return this.getLocation(id);
  }

  async placeInLocation(
    locationId: string,
    dto: PlaceInLocationInventoryDto,
    userRef: UserRef,
  ) {
    const actor = await this.resolveActingUser(userRef);
    const fingerprint = this.requestFingerprint({
      action: 'Place',
      locationId,
      itemId: dto.itemId,
      quantity: dto.quantity,
    });
    const rows = await this.executeLedgerAction(
      dto.requestId,
      fingerprint,
      async (tx) =>
        this.recordIssue(tx, {
          actor,
          itemId: dto.itemId,
          quantity: dto.quantity,
          issuedToId: null,
          locationId,
          note: this.optionalText(dto.note),
          requestId: dto.requestId,
          fingerprint,
        }),
    );
    return rows.map((row) => this.toTransactionView(row));
  }

  async sendBackToStore(
    locationId: string,
    dto: SendBackFromLocationDto,
    userRef: UserRef,
  ) {
    const actor = await this.resolveActingUser(userRef);
    const fingerprint = this.requestFingerprint({
      action: 'SendBack',
      locationId,
      itemId: dto.itemId,
      quantity: dto.quantity,
    });
    const note = this.optionalText(dto.note);
    const rows = await this.executeLedgerAction(
      dto.requestId,
      fingerprint,
      async (tx) => {
        const locked = await this.lockLocations(tx, [locationId]);
        if (!locked.has(locationId)) {
          throw new NotFoundException('Location not found');
        }
        const duplicate = await this.duplicateResultIfExists(
          tx,
          dto.requestId,
          fingerprint,
        );
        if (duplicate) return duplicate;
        const item = await tx.inventoryItem.findUnique({
          where: { id: dto.itemId },
          select: { id: true },
        });
        if (!item) throw new NotFoundException('Item not found');

        const { allocations, remaining } = await this.consumeRoomIssues(
          tx,
          locationId,
          dto.itemId,
          dto.quantity,
        );
        if (remaining > 0) {
          throw new ConflictException(
            'Location does not hold enough of this item',
          );
        }

        const stock = await this.incrementStock(
          tx,
          dto.itemId,
          dto.quantity,
          false,
        );
        if (!stock) throw new NotFoundException('Item not found');

        const created: TransactionRow[] = [];
        let actionIndex = 0;
        for (const allocation of allocations) {
          created.push(
            await tx.inventoryTransaction.create({
              data: {
                itemId: dto.itemId,
                type: InventoryTransactionType.Return,
                delta: allocation.quantity,
                issueId: allocation.issueId,
                locationId,
                note,
                recordedById: actor.userId,
                requestId: dto.requestId,
                actionIndex: actionIndex++,
                requestFingerprint: fingerprint,
              },
              include: transactionInclude,
            }),
          );
        }
        return { rows: created, lowStock: null };
      },
    );
    return rows.map((row) => this.toTransactionView(row));
  }

  async moveFromLocation(
    locationId: string,
    dto: MoveFromLocationDto,
    userRef: UserRef,
  ) {
    if (locationId === dto.toLocationId) {
      throw new BadRequestException(
        'Source and destination locations must be different',
      );
    }
    const actor = await this.resolveActingUser(userRef);
    const fingerprint = this.requestFingerprint({
      action: 'Move',
      locationId,
      itemId: dto.itemId,
      quantity: dto.quantity,
      toLocationId: dto.toLocationId,
    });
    const note = this.optionalText(dto.note);
    const rows = await this.executeLedgerAction(
      dto.requestId,
      fingerprint,
      async (tx) => {
        const locked = await this.lockLocations(tx, [
          locationId,
          dto.toLocationId,
        ]);
        const source = locked.get(locationId);
        if (!source) throw new NotFoundException('Location not found');
        const destination = locked.get(dto.toLocationId);
        if (!destination) {
          throw new NotFoundException('Destination location not found');
        }
        if (!destination.isActive) {
          throw new BadRequestException('Destination location is inactive');
        }
        const duplicate = await this.duplicateResultIfExists(
          tx,
          dto.requestId,
          fingerprint,
        );
        if (duplicate) return duplicate;

        const item = await tx.inventoryItem.findUnique({
          where: { id: dto.itemId },
          select: { id: true, isReturnable: true },
        });
        if (!item) throw new NotFoundException('Item not found');
        if (!item.isReturnable) {
          throw new BadRequestException(
            'Only returnable items can be moved between locations',
          );
        }

        const { allocations, remaining } = await this.consumeRoomIssues(
          tx,
          locationId,
          dto.itemId,
          dto.quantity,
        );
        if (remaining > 0) {
          throw new ConflictException(
            'Location does not hold enough of this item',
          );
        }

        const added = await this.incrementStock(
          tx,
          dto.itemId,
          dto.quantity,
          false,
        );
        if (!added) throw new NotFoundException('Item not found');
        const removed = await this.decrementStock(
          tx,
          dto.itemId,
          dto.quantity,
          false,
        );
        if (!removed) {
          throw new ConflictException('Stock changed while moving this item');
        }

        const created: TransactionRow[] = [];
        let actionIndex = 0;
        for (const allocation of allocations) {
          created.push(
            await tx.inventoryTransaction.create({
              data: {
                itemId: dto.itemId,
                type: InventoryTransactionType.Return,
                delta: allocation.quantity,
                issueId: allocation.issueId,
                locationId,
                recordedById: actor.userId,
                requestId: dto.requestId,
                actionIndex: actionIndex++,
                requestFingerprint: fingerprint,
              },
              include: transactionInclude,
            }),
          );
        }
        created.push(
          await tx.inventoryTransaction.create({
            data: {
              itemId: dto.itemId,
              type: InventoryTransactionType.Issue,
              delta: -dto.quantity,
              locationId: dto.toLocationId,
              note,
              recordedById: actor.userId,
              requestId: dto.requestId,
              actionIndex: actionIndex,
              requestFingerprint: fingerprint,
            },
            include: transactionInclude,
          }),
        );
        return { rows: created, lowStock: null };
      },
    );
    return rows.map((row) => this.toTransactionView(row));
  }

  /**
   * Writes off room stock for a location that the caller has already locked.
   * Kept separate from the idempotent public path so approving a write-off
   * request can reuse the exact same ledger logic inside its own transaction.
   */
  private async applyRoomWriteOffLocked(
    tx: Prisma.TransactionClient,
    params: {
      actor: ActingUser;
      locationId: string;
      itemId: string;
      quantity: number;
      note: string;
      requestId: string;
      fingerprint: string;
    },
  ): Promise<ActionResult> {
    const { actor, locationId, itemId, quantity, note, requestId } = params;
    const item = await tx.inventoryItem.findUnique({
      where: { id: itemId },
      select: { id: true },
    });
    if (!item) throw new NotFoundException('Item not found');

    const { allocations, remaining } = await this.consumeRoomIssues(
      tx,
      locationId,
      itemId,
      quantity,
    );
    if (remaining > 0) {
      throw new ConflictException('Location does not hold enough of this item');
    }

    // The paired Return (+n) and WriteOff (-n) leave spare stock unchanged.
    const added = await this.incrementStock(tx, itemId, quantity, false);
    if (!added) throw new NotFoundException('Item not found');
    const removed = await this.decrementStock(tx, itemId, quantity, false);
    if (!removed) {
      throw new ConflictException('Stock changed while writing off this item');
    }

    const created: TransactionRow[] = [];
    let actionIndex = 0;
    for (const allocation of allocations) {
      created.push(
        await tx.inventoryTransaction.create({
          data: {
            itemId,
            type: InventoryTransactionType.Return,
            delta: allocation.quantity,
            issueId: allocation.issueId,
            locationId,
            recordedById: actor.userId,
            requestId,
            actionIndex: actionIndex++,
            requestFingerprint: params.fingerprint,
          },
          include: transactionInclude,
        }),
      );
    }
    created.push(
      await tx.inventoryTransaction.create({
        data: {
          itemId,
          type: InventoryTransactionType.WriteOff,
          delta: -quantity,
          locationId,
          note,
          recordedById: actor.userId,
          requestId,
          actionIndex: actionIndex,
          requestFingerprint: params.fingerprint,
        },
        include: transactionInclude,
      }),
    );
    return { rows: created, lowStock: null };
  }

  async writeOffFromLocation(
    locationId: string,
    dto: WriteOffFromLocationDto,
    userRef: UserRef,
  ) {
    const actor = await this.resolveActingUser(userRef);
    const note = this.requiredNote(dto.note);
    const fingerprint = this.requestFingerprint({
      action: 'RoomWriteOff',
      locationId,
      itemId: dto.itemId,
      quantity: dto.quantity,
    });
    const rows = await this.executeLedgerAction(
      dto.requestId,
      fingerprint,
      async (tx) => {
        const locked = await this.lockLocations(tx, [locationId]);
        if (!locked.has(locationId)) {
          throw new NotFoundException('Location not found');
        }
        const duplicate = await this.duplicateResultIfExists(
          tx,
          dto.requestId,
          fingerprint,
        );
        if (duplicate) return duplicate;
        return this.applyRoomWriteOffLocked(tx, {
          actor,
          locationId,
          itemId: dto.itemId,
          quantity: dto.quantity,
          note,
          requestId: dto.requestId,
          fingerprint,
        });
      },
    );
    return rows.map((row) => this.toTransactionView(row));
  }

  // ─────────────────── lab in-charge / write-off requests ───────────────────

  private matchesWriteOffRequestFingerprint(
    row: {
      requestedById: string;
      locationId: string;
      itemId: string;
      quantity: number;
      reason: string;
      fineStudentId: string | null;
      fineAmount: number | null;
    },
    params: {
      actorId: string;
      locationId: string;
      itemId: string;
      quantity: number;
      reason: string;
      fineStudentId: string | null;
      fineAmount: number | null;
    },
  ): boolean {
    return (
      row.requestedById === params.actorId &&
      row.locationId === params.locationId &&
      row.itemId === params.itemId &&
      row.quantity === params.quantity &&
      row.reason.trim() === params.reason.trim() &&
      row.fineStudentId === params.fineStudentId &&
      row.fineAmount === params.fineAmount
    );
  }

  private toProposedFineView(row: {
    fineStudentId: string | null;
    fineAmount: number | null;
    fineStudent: {
      id: string;
      details: { name: string | null } | null;
      auth: { authId: string } | null;
      section: {
        id: string;
        name: string;
        class: { name: string };
        academicYear: { label: string };
      } | null;
    } | null;
  }) {
    if (!row.fineStudentId || !row.fineAmount || !row.fineStudent) {
      return null;
    }
    return {
      studentId: row.fineStudentId,
      amount: row.fineAmount,
      student: {
        userId: row.fineStudent.id,
        authId: row.fineStudent.auth?.authId ?? null,
        name: row.fineStudent.details?.name ?? null,
        section: row.fineStudent.section
          ? {
              id: row.fineStudent.section.id,
              name: row.fineStudent.section.name,
              className: row.fineStudent.section.class.name,
              academicYearLabel: row.fineStudent.section.academicYear.label,
            }
          : null,
      },
    };
  }

  private toInChargeRequestView(row: {
    id: string;
    locationId: string;
    itemId: string;
    quantity: number;
    reason: string;
    status: WriteOffRequestStatus;
    decisionNote: string | null;
    decidedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    fineStudentId: string | null;
    fineAmount: number | null;
    location: { id: string; name: string; type: InventoryLocationType };
    item: { id: string; name: string; unit: string };
    fineStudent: {
      id: string;
      details: { name: string | null } | null;
      auth: { authId: string } | null;
      section: {
        id: string;
        name: string;
        class: { name: string };
        academicYear: { label: string };
      } | null;
    } | null;
  }) {
    return {
      id: row.id,
      locationId: row.locationId,
      location: row.location,
      itemId: row.itemId,
      item: row.item,
      quantity: row.quantity,
      reason: row.reason,
      status: row.status,
      decisionNote: row.decisionNote,
      decidedAt: row.decidedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      proposedFine: this.toProposedFineView(row),
    };
  }

  private toApproverRequestView(row: WriteOffRequestRow) {
    return {
      ...this.toInChargeRequestView(row),
      requestedBy: {
        id: row.requestedBy.id,
        name: row.requestedBy.details?.name ?? null,
      },
      decidedBy: row.decidedBy
        ? {
            id: row.decidedBy.id,
            name: row.decidedBy.details?.name ?? null,
          }
        : null,
      fines: row.fines.map((fine) => this.toFineView(fine)),
    };
  }

  private async getWriteOffRequestRow(id: string) {
    const row = await this.prisma.inventoryWriteOffRequest.findUnique({
      where: { id },
      include: writeOffRequestInclude,
    });
    if (!row) throw new NotFoundException('Write-off request not found');
    return row;
  }

  private async notifyWriteOffApprovers(params: {
    requestId: string;
    requesterId: string;
    locationId: string;
    itemId: string;
    quantity: number;
    itemName: string;
    unit: string;
    locationName: string;
  }): Promise<void> {
    try {
      const recipients = await this.prisma.user.findMany({
        where: {
          isActive: true,
          id: { not: params.requesterId },
          OR: [{ role: 'Admin' }, { role: 'Teacher', isAccountant: true }],
        },
        select: { id: true },
      });
      const ids = recipients.map((row) => row.id);
      if (ids.length === 0) return;

      await this.notifications.notifyUsers(
        ids,
        NotificationType.InventoryWriteOffRequested,
        'Write-off request',
        `${params.quantity} ${params.unit} of "${params.itemName}" reported in ${params.locationName}.`,
        {
          writeOffRequestId: params.requestId,
          locationId: params.locationId,
          itemId: params.itemId,
        },
      );
    } catch (err) {
      this.logger.warn(
        `[inventory] write-off request notification failed request=${params.requestId}: ${String(err)}`,
      );
    }
  }

  private async notifyWriteOffDecision(params: {
    requestId: string;
    requesterId: string;
    status: WriteOffRequestStatus;
    quantity: number;
    itemName: string;
    unit: string;
    locationName: string;
  }): Promise<void> {
    try {
      const approved = params.status === WriteOffRequestStatus.Approved;
      await this.notifications.notifyUsers(
        [params.requesterId],
        NotificationType.InventoryWriteOffDecided,
        approved ? 'Write-off request approved' : 'Write-off request rejected',
        `Your request for ${params.quantity} ${params.unit} of "${params.itemName}" in ${params.locationName} was ${approved ? 'approved' : 'rejected'}.`,
        {
          writeOffRequestId: params.requestId,
          status: params.status,
        },
      );
    } catch (err) {
      this.logger.warn(
        `[inventory] write-off decision notification failed request=${params.requestId}: ${String(err)}`,
      );
    }
  }

  private assertFineAmount(amount: number): void {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new BadRequestException(
        'Fine amount must be a positive whole number of rupees',
      );
    }
  }

  private async assertActiveStudent(
    tx: Prisma.TransactionClient,
    studentId: string,
  ): Promise<{ id: string }> {
    const rows = await tx.$queryRaw<
      Array<{ id: string; role: string; isActive: boolean }>
    >(Prisma.sql`
      SELECT "id", "role", "isActive"
      FROM "User"
      WHERE "id" = ${studentId}
      FOR SHARE
    `);
    const student = rows[0];
    if (!student) throw new NotFoundException('Student not found');
    if (student.role !== 'Student' || !student.isActive) {
      throw new BadRequestException('Only an active student can be fined');
    }
    return { id: student.id };
  }

  private async notifyFineAdded(params: {
    fineId: string;
    writeOffRequestId: string;
    studentId: string;
    amount: number;
  }): Promise<void> {
    try {
      await this.notifications.notifyUsers(
        [params.studentId],
        NotificationType.InventoryFineAdded,
        'Inventory fine added',
        `An inventory fine of ₹${params.amount} was added for a write-off report.`,
        {
          inventoryFineId: params.fineId,
          writeOffRequestId: params.writeOffRequestId,
        },
      );
    } catch (err) {
      this.logger.warn(
        `[inventory] fine notification failed fine=${params.fineId}: ${String(err)}`,
      );
    }
  }

  private async findWriteOffRequestByRequestId(requestId: string) {
    return this.prisma.inventoryWriteOffRequest.findUnique({
      where: { requestId },
      include: writeOffRequestInclude,
    });
  }

  private async duplicateWriteOffRequestIfExists(
    requestId: string,
    params: {
      actorId: string;
      locationId: string;
      itemId: string;
      quantity: number;
      reason: string;
      fineStudentId: string | null;
      fineAmount: number | null;
    },
  ) {
    const existing = await this.findWriteOffRequestByRequestId(requestId);
    if (!existing) return null;
    if (!this.matchesWriteOffRequestFingerprint(existing, params)) {
      throw new ConflictException(
        'requestId has already been used for a different request',
      );
    }
    return existing;
  }

  async listMyLabs(userRef: UserRef): Promise<InChargeRoom[]> {
    const actor = await this.resolveActingUser(userRef);
    const locations = await this.prisma.inventoryLocation.findMany({
      where: { inChargeId: actor.userId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, type: true, isActive: true },
    });
    if (locations.length === 0) return [];

    const holdings = await this.prisma.$queryRaw<
      Array<{
        locationId: string;
        itemId: string;
        name: string;
        unit: string;
        quantity: number;
      }>
    >(Prisma.sql`
      SELECT
        t."locationId" AS "locationId",
        t."itemId" AS "itemId",
        i."name" AS "name",
        i."unit" AS "unit",
        (-SUM(t."delta") - SUM(t."returnedQuantity"))::int AS "quantity"
      FROM "InventoryTransaction" t
      JOIN "InventoryItem" i ON i."id" = t."itemId"
      WHERE t."type" = 'Issue'::"InventoryTransactionType"
        AND t."locationId" IN (${Prisma.join(locations.map((row) => row.id))})
      GROUP BY t."locationId", t."itemId", i."name", i."unit"
      HAVING (-SUM(t."delta") - SUM(t."returnedQuantity")) > 0
      ORDER BY i."name" ASC, t."itemId" ASC
    `);

    const byLocation = new Map<string, InChargeRoomItem[]>();
    for (const row of holdings) {
      const items = byLocation.get(row.locationId) ?? [];
      items.push({
        itemId: row.itemId,
        name: row.name,
        unit: row.unit,
        quantity: row.quantity,
      });
      byLocation.set(row.locationId, items);
    }

    return locations.map((location) => {
      const items = byLocation.get(location.id) ?? [];
      return {
        ...location,
        itemCount: items.length,
        totalUnits: items.reduce((total, item) => total + item.quantity, 0),
        items,
      };
    });
  }

  async listMyWriteOffRequests(userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    const rows = await this.prisma.inventoryWriteOffRequest.findMany({
      where: { location: { inChargeId: actor.userId } },
      include: writeOffRequestInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map((row) => this.toInChargeRequestView(row));
  }

  async createWriteOffRequest(userRef: UserRef, dto: CreateWriteOffRequestDto) {
    const actor = await this.resolveActingUser(userRef);
    const reason = this.requiredNote(dto.reason);
    if (dto.fine) this.assertFineAmount(dto.fine.amount);
    const fineStudentId = dto.fine?.studentId ?? null;
    const fineAmount = dto.fine?.amount ?? null;
    const params = {
      actorId: actor.userId,
      locationId: dto.locationId,
      itemId: dto.itemId,
      quantity: dto.quantity,
      reason,
      fineStudentId,
      fineAmount,
    };

    let created = false;
    let resultRow: WriteOffRequestRow;
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const locked = await this.lockLocations(tx, [dto.locationId]);
        const location = locked.get(dto.locationId);
        if (!location) throw new NotFoundException('Location not found');
        if (location.inChargeId !== actor.userId) {
          throw new ForbiddenException('You are not in charge of this room');
        }

        const existing = await tx.inventoryWriteOffRequest.findUnique({
          where: { requestId: dto.requestId },
          include: writeOffRequestInclude,
        });
        if (existing) {
          if (!this.matchesWriteOffRequestFingerprint(existing, params)) {
            throw new ConflictException(
              'requestId has already been used for a different request',
            );
          }
          return { row: existing, created: false };
        }

        const item = await tx.inventoryItem.findUnique({
          where: { id: dto.itemId },
          select: { id: true },
        });
        if (!item) throw new NotFoundException('Item not found');

        if (fineStudentId) {
          await this.assertActiveStudent(tx, fineStudentId);
        }

        const held = await this.roomHeldQuantity(
          tx,
          dto.locationId,
          dto.itemId,
        );
        const pending = await tx.inventoryWriteOffRequest.aggregate({
          where: {
            locationId: dto.locationId,
            itemId: dto.itemId,
            status: WriteOffRequestStatus.Pending,
          },
          _sum: { quantity: true },
        });
        const available = held - (pending._sum.quantity ?? 0);
        if (dto.quantity > available) {
          throw new ConflictException(
            'Requested quantity exceeds the room count not already pending write-off',
          );
        }

        const row = await tx.inventoryWriteOffRequest.create({
          data: {
            locationId: dto.locationId,
            itemId: dto.itemId,
            quantity: dto.quantity,
            reason,
            requestedById: actor.userId,
            requestId: dto.requestId,
            fineStudentId,
            fineAmount,
          },
          include: writeOffRequestInclude,
        });
        return { row, created: true };
      });
      resultRow = result.row;
      created = result.created;
    } catch (err) {
      if (this.isUniqueError(err)) {
        const original = await this.duplicateWriteOffRequestIfExists(
          dto.requestId,
          params,
        );
        if (original) return this.toInChargeRequestView(original);
        throw new ConflictException('requestId has already been used');
      }
      throw err;
    }

    if (created) {
      await this.notifyWriteOffApprovers({
        requestId: resultRow.id,
        requesterId: resultRow.requestedById,
        locationId: resultRow.locationId,
        itemId: resultRow.itemId,
        quantity: resultRow.quantity,
        itemName: resultRow.item.name,
        unit: resultRow.item.unit,
        locationName: resultRow.location.name,
      });
    }
    return this.toInChargeRequestView(resultRow);
  }

  async listWriteOffRequests(query: WriteOffRequestQueryDto = {}) {
    const where: Prisma.InventoryWriteOffRequestWhereInput = {};
    if (query.status) where.status = query.status;
    const rows = await this.prisma.inventoryWriteOffRequest.findMany({
      where,
      include: writeOffRequestInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map((row) => this.toApproverRequestView(row));
  }

  async approveWriteOffRequest(
    requestId: string,
    dto: ApproveWriteOffRequestDto,
    userRef: UserRef,
  ) {
    return this.decideWriteOffRequest(requestId, userRef, {
      status: WriteOffRequestStatus.Approved,
      note: this.optionalText(dto.note),
    });
  }

  async rejectWriteOffRequest(
    requestId: string,
    dto: RejectWriteOffRequestDto,
    userRef: UserRef,
  ) {
    return this.decideWriteOffRequest(requestId, userRef, {
      status: WriteOffRequestStatus.Rejected,
      note: this.requiredNote(dto.note),
    });
  }

  private async decideWriteOffRequest(
    requestId: string,
    userRef: UserRef,
    decision: {
      status: Exclude<WriteOffRequestStatus, 'Pending'>;
      note: string | null;
    },
  ) {
    const actor = await this.resolveActingUser(userRef);
    let createdFine: { id: string; studentId: string; amount: number } | null;
    try {
      createdFine = await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<WriteOffRequestLockRow[]>(Prisma.sql`
          SELECT
            "id",
            "locationId",
            "itemId",
            "quantity",
            "reason",
            "status",
            "requestedById",
            "requestId",
            "fineStudentId",
            "fineAmount"
          FROM "InventoryWriteOffRequest"
          WHERE "id" = ${requestId}
          FOR UPDATE
        `);
        const row = locked[0];
        if (!row) throw new NotFoundException('Write-off request not found');
        if (row.status !== WriteOffRequestStatus.Pending) {
          throw new ConflictException(
            'Write-off request has already been decided',
          );
        }
        if (row.requestedById === actor.userId) {
          throw new ForbiddenException(
            'You cannot decide your own write-off request',
          );
        }

        const proposedFine =
          row.fineStudentId && row.fineAmount
            ? { studentId: row.fineStudentId, amount: row.fineAmount }
            : null;
        if (decision.status === WriteOffRequestStatus.Approved) {
          if (proposedFine) {
            this.assertFineAmount(proposedFine.amount);
            await this.assertActiveStudent(tx, proposedFine.studentId);
          }
          const locations = await this.lockLocations(tx, [row.locationId]);
          if (!locations.has(row.locationId)) {
            throw new NotFoundException('Location not found');
          }
          const ledgerRequestId = `writeoff-request-${row.id}`;
          const fingerprint = this.requestFingerprint({
            action: 'RoomWriteOffApproval',
            requestId: row.id,
            locationId: row.locationId,
            itemId: row.itemId,
            quantity: row.quantity,
          });
          await this.applyRoomWriteOffLocked(tx, {
            actor,
            locationId: row.locationId,
            itemId: row.itemId,
            quantity: row.quantity,
            note: decision.note ?? row.reason,
            requestId: ledgerRequestId,
            fingerprint,
          });
        }

        await tx.inventoryWriteOffRequest.update({
          where: { id: row.id },
          data: {
            status: decision.status,
            decidedById: actor.userId,
            decidedAt: new Date(),
            decisionNote: decision.note,
          },
        });

        if (
          decision.status === WriteOffRequestStatus.Approved &&
          proposedFine
        ) {
          return tx.inventoryFine.create({
            data: {
              writeOffRequestId: row.id,
              studentId: proposedFine.studentId,
              amount: proposedFine.amount,
              createdById: actor.userId,
            },
            select: { id: true, studentId: true, amount: true },
          });
        }

        return null;
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException(
          'This write-off request already has an active fine',
        );
      }
      throw err;
    }

    const row = await this.getWriteOffRequestRow(requestId);
    await this.notifyWriteOffDecision({
      requestId: row.id,
      requesterId: row.requestedById,
      status: decision.status,
      quantity: row.quantity,
      itemName: row.item.name,
      unit: row.item.unit,
      locationName: row.location.name,
    });
    if (createdFine) {
      await this.notifyFineAdded({
        fineId: createdFine.id,
        writeOffRequestId: row.id,
        studentId: createdFine.studentId,
        amount: createdFine.amount,
      });
    }
    return this.toApproverRequestView(row);
  }

  // ───────────────────────────── fines ─────────────────────────────

  async searchStudents(query: InventoryStudentQueryDto) {
    const search = query.search?.trim();
    const rows = await this.prisma.user.findMany({
      where: {
        role: 'Student',
        isActive: true,
        ...(search
          ? {
              OR: [
                {
                  details: {
                    name: { contains: search, mode: 'insensitive' },
                  },
                },
                {
                  auth: {
                    authId: { contains: search, mode: 'insensitive' },
                  },
                },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        details: { select: { name: true } },
        auth: { select: { authId: true } },
        section: {
          select: {
            id: true,
            name: true,
            class: { select: { name: true } },
            academicYear: { select: { label: true } },
          },
        },
      },
      orderBy: [
        { details: { name: 'asc' } },
        { auth: { authId: 'asc' } },
        { id: 'asc' },
      ],
      take: 20,
    });
    return rows.map((row) => ({
      userId: row.id,
      authId: row.auth?.authId ?? null,
      name: row.details?.name ?? null,
      section: row.section
        ? {
            id: row.section.id,
            name: row.section.name,
            className: row.section.class.name,
            academicYearLabel: row.section.academicYear.label,
          }
        : null,
    }));
  }

  async addFineToWriteOffRequest(
    requestId: string,
    dto: CreateInventoryFineDto,
    userRef: UserRef,
  ) {
    const actor = await this.resolveActingUser(userRef);
    this.assertFineAmount(dto.amount);
    let fine: StaffFineRow;
    try {
      fine = await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{ id: string; status: WriteOffRequestStatus }>
        >(Prisma.sql`
          SELECT "id", "status"
          FROM "InventoryWriteOffRequest"
          WHERE "id" = ${requestId}
          FOR UPDATE
        `);
        const row = locked[0];
        if (!row) throw new NotFoundException('Write-off request not found');
        if (row.status !== WriteOffRequestStatus.Approved) {
          throw new ConflictException(
            'Only approved write-off requests can be fined',
          );
        }
        const existing = await tx.inventoryFine.findFirst({
          where: {
            writeOffRequestId: requestId,
            status: { not: 'Waived' },
          },
          select: { id: true },
        });
        if (existing) {
          throw new ConflictException(
            'This write-off request already has an active fine',
          );
        }
        await this.assertActiveStudent(tx, dto.studentId);
        return tx.inventoryFine.create({
          data: {
            writeOffRequestId: requestId,
            studentId: dto.studentId,
            amount: dto.amount,
            createdById: actor.userId,
          },
          include: staffFineInclude,
        });
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException(
          'This write-off request already has an active fine',
        );
      }
      throw err;
    }

    await this.notifyFineAdded({
      fineId: fine.id,
      writeOffRequestId: requestId,
      studentId: fine.studentId,
      amount: fine.amount,
    });
    return this.toStaffFineView(fine);
  }

  async listFines(query: InventoryFineQueryDto = {}) {
    const where: Prisma.InventoryFineWhereInput = {};
    if (query.status) where.status = query.status;
    const [rows, due] = await Promise.all([
      this.prisma.inventoryFine.findMany({
        where,
        include: staffFineInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.inventoryFine.aggregate({
        where: { status: 'Pending' },
        _sum: { amount: true },
      }),
    ]);
    return {
      items: rows.map((row) => this.toStaffFineView(row)),
      totalDue: due._sum.amount ?? 0,
    };
  }

  async listMyFines(userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    if (actor.role !== 'Student' || !actor.isActive) {
      throw new ForbiddenException('Student access required');
    }
    const [rows, due] = await Promise.all([
      this.prisma.inventoryFine.findMany({
        where: { studentId: actor.userId },
        include: staffFineInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.inventoryFine.aggregate({
        where: { studentId: actor.userId, status: 'Pending' },
        _sum: { amount: true },
      }),
    ]);
    return {
      items: rows.map((row) => this.toMyFineView(row)),
      totalDue: due._sum.amount ?? 0,
    };
  }

  async payFine(fineId: string, dto: PayInventoryFineDto, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    const note = this.optionalText(dto.note);
    const updated = await this.prisma.$transaction(async (tx) => {
      const fine = await tx.inventoryFine.findUnique({
        where: { id: fineId },
        select: { id: true, status: true },
      });
      if (!fine) throw new NotFoundException('Fine not found');
      if (fine.status !== 'Pending') {
        throw new ConflictException(
          `Fine is already ${fine.status.toLowerCase()}`,
        );
      }
      const result = await tx.inventoryFine.updateMany({
        where: { id: fineId, status: 'Pending' },
        data: {
          status: 'Paid',
          settledById: actor.userId,
          settledAt: new Date(),
          ...(note ? { note } : {}),
        },
      });
      if (result.count !== 1) {
        throw new ConflictException('Fine has already been settled');
      }
      const settled = await tx.inventoryFine.findUnique({
        where: { id: fineId },
        include: staffFineInclude,
      });
      if (!settled) throw new NotFoundException('Fine not found');
      return settled;
    });
    return this.toStaffFineView(updated);
  }

  async waiveFine(
    fineId: string,
    dto: WaiveInventoryFineDto,
    userRef: UserRef,
  ) {
    const note = this.requiredNote(dto.note);
    const actor = await this.resolveActingUser(userRef);
    const updated = await this.prisma.$transaction(async (tx) => {
      const fine = await tx.inventoryFine.findUnique({
        where: { id: fineId },
        select: { id: true, status: true },
      });
      if (!fine) throw new NotFoundException('Fine not found');
      if (fine.status !== 'Pending') {
        throw new ConflictException(
          `Fine is already ${fine.status.toLowerCase()}`,
        );
      }
      const result = await tx.inventoryFine.updateMany({
        where: { id: fineId, status: 'Pending' },
        data: {
          status: 'Waived',
          settledById: actor.userId,
          settledAt: new Date(),
          note,
        },
      });
      if (result.count !== 1) {
        throw new ConflictException('Fine has already been settled');
      }
      const settled = await tx.inventoryFine.findUnique({
        where: { id: fineId },
        include: staffFineInclude,
      });
      if (!settled) throw new NotFoundException('Fine not found');
      return settled;
    });
    return this.toStaffFineView(updated);
  }

  // ───────────────────────────── categories ─────────────────────────────

  async listCategories() {
    return this.prisma.inventoryCategory.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { items: true } } },
    });
  }

  async createCategory(dto: CreateInventoryCategoryDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Category name is required');
    try {
      return await this.prisma.inventoryCategory.create({
        data: { name },
        include: { _count: { select: { items: true } } },
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Category name already exists');
      }
      throw err;
    }
  }

  async updateCategory(id: string, dto: UpdateInventoryCategoryDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Category name is required');
    const existing = await this.prisma.inventoryCategory.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Category not found');
    try {
      return await this.prisma.inventoryCategory.update({
        where: { id },
        data: { name },
        include: { _count: { select: { items: true } } },
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Category name already exists');
      }
      throw err;
    }
  }

  async deleteCategory(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const category = await tx.inventoryCategory.findUnique({
        where: { id },
        select: { id: true, _count: { select: { items: true } } },
      });
      if (!category) throw new NotFoundException('Category not found');
      if (category._count.items > 0) {
        throw new ConflictException('Category has items and cannot be deleted');
      }
      await tx.inventoryCategory.delete({ where: { id } });
      return { id, deleted: true };
    });
  }

  // ─────────────────────────────── items ───────────────────────────────

  private async ensureCategory(categoryId: string): Promise<void> {
    const category = await this.prisma.inventoryCategory.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!category) throw new BadRequestException('Category not found');
  }

  private async outstandingByItem(
    itemIds: string[],
  ): Promise<Map<string, number>> {
    if (itemIds.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<
      Array<{ itemId: string; outstanding: number }>
    >(Prisma.sql`
      SELECT
        "itemId",
        COALESCE(SUM(-"delta" - "returnedQuantity"), 0)::int AS "outstanding"
      FROM "InventoryTransaction"
      WHERE "type" = 'Issue'::"InventoryTransactionType"
        AND "itemId" IN (${Prisma.join(itemIds)})
      GROUP BY "itemId"
    `);
    return new Map(rows.map((row) => [row.itemId, row.outstanding]));
  }

  async listItems(query: InventoryItemQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const conditions: Prisma.Sql[] = [];

    if (query.search?.trim()) {
      const like = `%${query.search.trim()}%`;
      conditions.push(Prisma.sql`(
        i."name" ILIKE ${like}
        OR COALESCE(i."shelf", '') ILIKE ${like}
      )`);
    }
    if (query.categoryId) {
      conditions.push(Prisma.sql`i."categoryId" = ${query.categoryId}`);
    }
    if (query.lowStock !== undefined) {
      conditions.push(
        query.lowStock
          ? Prisma.sql`i."quantity" <= i."reorderLevel"`
          : Prisma.sql`i."quantity" > i."reorderLevel"`,
      );
    }
    if (query.active !== undefined) {
      conditions.push(Prisma.sql`i."isActive" = ${query.active}`);
    }

    const whereSql =
      conditions.length > 0
        ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
        : Prisma.empty;
    const offset = (page - 1) * pageSize;

    const [countRows, idRows] = await Promise.all([
      this.prisma.$queryRaw<Array<{ total: number }>>(Prisma.sql`
        SELECT COUNT(*)::int AS "total" FROM "InventoryItem" i
        ${whereSql}
      `),
      this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT i."id" FROM "InventoryItem" i
        ${whereSql}
        ORDER BY i."name" ASC, i."id" ASC
        LIMIT ${pageSize} OFFSET ${offset}
      `),
    ]);
    const total = countRows[0]?.total ?? 0;
    const ids = idRows.map((row) => row.id);
    const totalPages = Math.ceil(total / pageSize);

    if (ids.length === 0) {
      return { items: [], total, page, pageSize, totalPages };
    }

    const [rows, outstanding] = await Promise.all([
      this.prisma.inventoryItem.findMany({
        where: { id: { in: ids } },
        include: itemInclude,
      }),
      this.outstandingByItem(ids),
    ]);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return {
      items: ids
        .map((id) => byId.get(id))
        .filter((row): row is ItemRow => row !== undefined)
        .map((row) =>
          this.toItemView(row, row.quantity + (outstanding.get(row.id) ?? 0)),
        ),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  async getItem(id: string) {
    const item = await this.prisma.inventoryItem.findUnique({
      where: { id },
      include: itemInclude,
    });
    if (!item) throw new NotFoundException('Item not found');

    const [outstanding, locations] = await Promise.all([
      this.prisma.$queryRaw<Array<{ outstanding: number }>>(Prisma.sql`
        SELECT COALESCE(SUM(-"delta" - "returnedQuantity"), 0)::int AS "outstanding"
        FROM "InventoryTransaction"
        WHERE "type" = 'Issue'::"InventoryTransactionType"
          AND "itemId" = ${id}
      `),
      this.prisma.$queryRaw<
        Array<{
          locationId: string;
          locationName: string;
          locationType: InventoryLocationType;
          quantity: number;
        }>
      >(Prisma.sql`
        SELECT
          l."id" AS "locationId",
          l."name" AS "locationName",
          l."type" AS "locationType",
          (-SUM(t."delta") - SUM(t."returnedQuantity"))::int AS "quantity"
        FROM "InventoryTransaction" t
        JOIN "InventoryLocation" l ON l."id" = t."locationId"
        WHERE t."type" = 'Issue'::"InventoryTransactionType"
          AND t."itemId" = ${id}
        GROUP BY l."id", l."name", l."type"
        HAVING (-SUM(t."delta") - SUM(t."returnedQuantity")) > 0
        ORDER BY l."name" ASC, l."id" ASC
      `),
    ]);

    const issuedOut = outstanding[0]?.outstanding ?? 0;
    return {
      ...this.toItemView(item, item.quantity + issuedOut),
      locations,
    };
  }

  async createItem(dto: CreateInventoryItemDto) {
    if (dto.categoryId) await this.ensureCategory(dto.categoryId);
    try {
      const item = await this.prisma.inventoryItem.create({
        data: {
          name: dto.name.trim(),
          categoryId: dto.categoryId ?? null,
          unit: dto.unit.trim(),
          reorderLevel: dto.reorderLevel ?? 0,
          isReturnable: dto.isReturnable ?? false,
          shelf: this.optionalText(dto.shelf),
        },
        select: { id: true },
      });
      return this.getItem(item.id);
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Item name already exists');
      }
      if (this.isForeignKeyError(err)) {
        throw new BadRequestException('Category not found');
      }
      throw err;
    }
  }

  async updateItem(id: string, dto: UpdateInventoryItemDto) {
    const existing = await this.prisma.inventoryItem.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Item not found');
    if (dto.categoryId) await this.ensureCategory(dto.categoryId);

    const data: Prisma.InventoryItemUncheckedUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.categoryId !== undefined) data.categoryId = dto.categoryId;
    if (dto.unit !== undefined) data.unit = dto.unit.trim();
    if (dto.reorderLevel !== undefined) data.reorderLevel = dto.reorderLevel;
    if (dto.isReturnable !== undefined) data.isReturnable = dto.isReturnable;
    if (dto.shelf !== undefined) data.shelf = this.optionalText(dto.shelf);

    try {
      await this.prisma.inventoryItem.update({
        where: { id },
        data,
      });
      return this.getItem(id);
    } catch (err) {
      if (this.isUniqueError(err)) {
        throw new ConflictException('Item name already exists');
      }
      if (this.isForeignKeyError(err)) {
        throw new BadRequestException('Category not found');
      }
      throw err;
    }
  }

  private async setItemActive(id: string, active: boolean) {
    const existing = await this.prisma.inventoryItem.findUnique({
      where: { id },
      select: { id: true, isActive: true },
    });
    if (!existing) throw new NotFoundException('Item not found');
    if (existing.isActive !== active) {
      await this.prisma.inventoryItem.update({
        where: { id },
        data: { isActive: active },
      });
    }
    return this.getItem(id);
  }

  async deactivateItem(id: string) {
    return this.setItemActive(id, false);
  }

  async reactivateItem(id: string) {
    return this.setItemActive(id, true);
  }

  // ──────────────────────────── transactions ────────────────────────────

  async purchase(dto: PurchaseInventoryDto, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    const fingerprint = this.requestFingerprint({
      action: 'Purchase',
      itemId: dto.itemId,
      quantity: dto.quantity,
    });
    const rows = await this.executeLedgerAction(
      dto.requestId,
      fingerprint,
      async (tx) => {
        const item = await tx.inventoryItem.findUnique({
          where: { id: dto.itemId },
          select: { id: true, isActive: true },
        });
        if (!item) throw new NotFoundException('Item not found');
        if (!item.isActive) {
          throw new BadRequestException('Inactive items cannot be purchased');
        }

        const stock = await this.incrementStock(
          tx,
          dto.itemId,
          dto.quantity,
          true,
        );
        if (!stock) {
          const duplicate = await this.duplicateResultIfExists(
            tx,
            dto.requestId,
            fingerprint,
          );
          if (duplicate) return duplicate;
          const current = await tx.inventoryItem.findUnique({
            where: { id: dto.itemId },
            select: { isActive: true },
          });
          if (!current) throw new NotFoundException('Item not found');
          throw new BadRequestException('Inactive items cannot be purchased');
        }

        const row = await tx.inventoryTransaction.create({
          data: {
            itemId: dto.itemId,
            type: InventoryTransactionType.Purchase,
            delta: dto.quantity,
            unitCost: dto.unitCost ?? null,
            vendorName: this.optionalText(dto.vendorName),
            billNumber: this.optionalText(dto.billNumber),
            note: this.optionalText(dto.note),
            recordedById: actor.userId,
            requestId: dto.requestId,
            actionIndex: 0,
            requestFingerprint: fingerprint,
          },
          include: transactionInclude,
        });
        return { rows: [row], lowStock: null };
      },
    );
    return this.toTransactionView(rows[0]);
  }

  async issue(dto: IssueInventoryDto, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    const issuedToId = dto.issuedToId ?? null;
    const locationId = dto.locationId ?? null;
    const fingerprint = this.requestFingerprint({
      action: 'Issue',
      itemId: dto.itemId,
      quantity: dto.quantity,
      issuedToId,
      locationId,
    });
    const rows = await this.executeLedgerAction(
      dto.requestId,
      fingerprint,
      async (tx) =>
        this.recordIssue(tx, {
          actor,
          itemId: dto.itemId,
          quantity: dto.quantity,
          issuedToId,
          locationId,
          note: this.optionalText(dto.note),
          requestId: dto.requestId,
          fingerprint,
        }),
    );
    return this.toTransactionView(rows[0]);
  }

  async returnTransaction(dto: ReturnInventoryDto, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    const fingerprint = this.requestFingerprint({
      action: 'Return',
      issueId: dto.issueId,
      quantity: dto.quantity,
    });
    const rows = await this.executeLedgerAction(
      dto.requestId,
      fingerprint,
      async (tx) => {
        const updated = await tx.$queryRaw<IssueUpdateRow[]>(Prisma.sql`
          UPDATE "InventoryTransaction"
          SET "returnedQuantity" = "returnedQuantity" + ${dto.quantity},
              "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ${dto.issueId}
            AND "type" = 'Issue'::"InventoryTransactionType"
            AND "returnedQuantity" + ${dto.quantity} <= -"delta"
          RETURNING "id", "itemId", "delta", "returnedQuantity", "locationId"
        `);
        const issue = updated[0];

        if (!issue) {
          const duplicate = await this.duplicateResultIfExists(
            tx,
            dto.requestId,
            fingerprint,
          );
          if (duplicate) return duplicate;

          const existingIssue = await tx.inventoryTransaction.findUnique({
            where: { id: dto.issueId },
            select: {
              id: true,
              type: true,
              delta: true,
              returnedQuantity: true,
              itemId: true,
              item: { select: { isReturnable: true } },
            },
          });
          if (!existingIssue) throw new NotFoundException('Issue not found');
          if (existingIssue.type !== InventoryTransactionType.Issue) {
            throw new BadRequestException('Only an issue can be returned');
          }
          if (!existingIssue.item.isReturnable) {
            throw new BadRequestException('This item is not returnable');
          }
          const remaining =
            -existingIssue.delta - existingIssue.returnedQuantity;
          if (remaining <= 0) {
            throw new ConflictException(
              'Issue has already been fully returned',
            );
          }
          if (dto.quantity > remaining) {
            throw new ConflictException(
              `Only ${remaining} remain to be returned`,
            );
          }
          throw new ConflictException('Return could not be recorded; retry');
        }

        const item = await tx.inventoryItem.findUnique({
          where: { id: issue.itemId },
          select: { id: true, isReturnable: true },
        });
        if (!item) throw new NotFoundException('Item not found');
        if (!item.isReturnable) {
          throw new BadRequestException('This item is not returnable');
        }

        const stock = await this.incrementStock(
          tx,
          issue.itemId,
          dto.quantity,
          false,
        );
        if (!stock) throw new NotFoundException('Item not found');

        const row = await tx.inventoryTransaction.create({
          data: {
            itemId: issue.itemId,
            type: InventoryTransactionType.Return,
            delta: dto.quantity,
            issueId: dto.issueId,
            locationId: issue.locationId,
            note: this.optionalText(dto.note),
            recordedById: actor.userId,
            requestId: dto.requestId,
            actionIndex: 0,
            requestFingerprint: fingerprint,
          },
          include: transactionInclude,
        });
        return { rows: [row], lowStock: null };
      },
    );
    return this.toTransactionView(rows[0]);
  }

  async writeOff(dto: WriteOffInventoryDto, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    const note = this.requiredNote(dto.note);
    const fingerprint = this.requestFingerprint({
      action: 'WriteOff',
      itemId: dto.itemId,
      quantity: dto.quantity,
    });
    const rows = await this.executeLedgerAction(
      dto.requestId,
      fingerprint,
      async (tx) => {
        const stock = await this.decrementStock(
          tx,
          dto.itemId,
          dto.quantity,
          false,
        );
        if (!stock) {
          const duplicate = await this.duplicateResultIfExists(
            tx,
            dto.requestId,
            fingerprint,
          );
          if (duplicate) return duplicate;
          return this.throwDecrementFailure(
            tx,
            dto.itemId,
            dto.quantity,
            false,
          );
        }

        const row = await tx.inventoryTransaction.create({
          data: {
            itemId: dto.itemId,
            type: InventoryTransactionType.WriteOff,
            delta: -dto.quantity,
            note,
            recordedById: actor.userId,
            requestId: dto.requestId,
            actionIndex: 0,
            requestFingerprint: fingerprint,
          },
          include: transactionInclude,
        });
        return { rows: [row], lowStock: this.crossingFor(stock, dto.quantity) };
      },
    );
    return this.toTransactionView(rows[0]);
  }

  async adjust(dto: AdjustInventoryDto, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    const note = this.requiredNote(dto.note);
    if (dto.quantity === 0) {
      throw new BadRequestException('Adjustment quantity must not be zero');
    }
    const fingerprint = this.requestFingerprint({
      action: 'Adjustment',
      itemId: dto.itemId,
      quantity: dto.quantity,
    });
    const rows = await this.executeLedgerAction(
      dto.requestId,
      fingerprint,
      async (tx) => {
        if (dto.quantity > 0) {
          const stock = await this.incrementStock(
            tx,
            dto.itemId,
            dto.quantity,
            false,
          );
          if (!stock) {
            const duplicate = await this.duplicateResultIfExists(
              tx,
              dto.requestId,
              fingerprint,
            );
            if (duplicate) return duplicate;
            throw new NotFoundException('Item not found');
          }
          const row = await tx.inventoryTransaction.create({
            data: {
              itemId: dto.itemId,
              type: InventoryTransactionType.Adjustment,
              delta: dto.quantity,
              note,
              recordedById: actor.userId,
              requestId: dto.requestId,
              actionIndex: 0,
              requestFingerprint: fingerprint,
            },
            include: transactionInclude,
          });
          return { rows: [row], lowStock: null };
        }

        const amount = -dto.quantity;
        const stock = await this.decrementStock(tx, dto.itemId, amount, false);
        if (!stock) {
          const duplicate = await this.duplicateResultIfExists(
            tx,
            dto.requestId,
            fingerprint,
          );
          if (duplicate) return duplicate;
          return this.throwDecrementFailure(tx, dto.itemId, amount, false);
        }
        const row = await tx.inventoryTransaction.create({
          data: {
            itemId: dto.itemId,
            type: InventoryTransactionType.Adjustment,
            delta: dto.quantity,
            note,
            recordedById: actor.userId,
            requestId: dto.requestId,
            actionIndex: 0,
            requestFingerprint: fingerprint,
          },
          include: transactionInclude,
        });
        return { rows: [row], lowStock: this.crossingFor(stock, amount) };
      },
    );
    return this.toTransactionView(rows[0]);
  }

  async listTransactions(query: InventoryTransactionQueryDto) {
    this.assertValidDateRange(query.from, query.to);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.InventoryTransactionWhereInput = {};
    if (query.itemId) where.itemId = query.itemId;
    if (query.type) where.type = query.type;
    if (query.locationId) where.locationId = query.locationId;
    if (query.personId) {
      where.OR = [
        { issuedToId: query.personId },
        { recordedById: query.personId },
      ];
    }
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: istDateStart(query.from) } : {}),
        ...(query.to ? { lt: istDateEndExclusive(query.to) } : {}),
      };
    }

    const [total, rows] = await Promise.all([
      this.prisma.inventoryTransaction.count({ where }),
      this.prisma.inventoryTransaction.findMany({
        where,
        include: transactionInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map((row) => this.toTransactionView(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async listOutstanding() {
    const ids = await this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT "id" FROM "InventoryTransaction"
      WHERE "type" = 'Issue'::"InventoryTransactionType"
        AND "returnedQuantity" < -"delta"
      ORDER BY "createdAt" ASC, "id" ASC
    `);
    if (ids.length === 0) return [];

    const rows = await this.prisma.inventoryTransaction.findMany({
      where: { id: { in: ids.map((row) => row.id) } },
      include: transactionInclude,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids
      .map((row) => byId.get(row.id))
      .filter((row): row is TransactionRow => row !== undefined)
      .map((row) => this.toTransactionView(row));
  }

  private async purchaseSpend(from?: string, to?: string): Promise<number> {
    const conditions: Prisma.Sql[] = [
      Prisma.sql`"type" = 'Purchase'::"InventoryTransactionType"`,
      Prisma.sql`"unitCost" IS NOT NULL`,
    ];
    if (from) {
      conditions.push(Prisma.sql`"createdAt" >= ${istDateStart(from)}`);
    }
    if (to) {
      conditions.push(Prisma.sql`"createdAt" < ${istDateEndExclusive(to)}`);
    }
    const rows = await this.prisma.$queryRaw<
      Array<{ spend: bigint | number | string | null }>
    >(Prisma.sql`
      SELECT COALESCE(SUM("unitCost" * "delta"), 0) AS "spend"
      FROM "InventoryTransaction"
      WHERE ${Prisma.join(conditions, ' AND ')}
    `);
    return Number(rows[0]?.spend ?? 0);
  }

  async summary(query: InventorySummaryQueryDto) {
    this.assertValidDateRange(query.from, query.to);
    const [itemCount, lowStockRows, outstandingRows, purchaseSpend] =
      await Promise.all([
        this.prisma.inventoryItem.count(),
        this.prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
          SELECT COUNT(*)::int AS "count" FROM "InventoryItem"
          WHERE "isActive" = true AND "quantity" <= "reorderLevel"
        `),
        this.prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
          SELECT COUNT(*)::int AS "count" FROM "InventoryTransaction"
          WHERE "type" = 'Issue'::"InventoryTransactionType"
            AND "returnedQuantity" < -"delta"
        `),
        this.purchaseSpend(query.from, query.to),
      ]);

    return {
      itemCount,
      lowStockCount: lowStockRows[0]?.count ?? 0,
      outstandingCount: outstandingRows[0]?.count ?? 0,
      purchaseSpend,
    };
  }
}
