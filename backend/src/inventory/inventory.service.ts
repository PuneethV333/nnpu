import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  InventoryTransactionType,
  NotificationType,
  Prisma,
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
  CreateInventoryCategoryDto,
  CreateInventoryItemDto,
  InventoryItemQueryDto,
  InventorySummaryQueryDto,
  InventoryTransactionQueryDto,
  IssueInventoryDto,
  PurchaseInventoryDto,
  ReturnInventoryDto,
  SetAccountantDto,
  UpdateInventoryCategoryDto,
  UpdateInventoryItemDto,
  WriteOffInventoryDto,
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
  recordedBy: {
    select: { id: true, details: { select: { name: true } } },
  },
  issue: { select: { id: true, createdAt: true } },
} satisfies Prisma.InventoryTransactionInclude;

type TransactionRow = Prisma.InventoryTransactionGetPayload<{
  include: typeof transactionInclude;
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
};

type LowStockCrossing = {
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  reorderLevel: number;
};

type LedgerResult = {
  row: TransactionRow;
  lowStock: LowStockCrossing | null;
};

type ActingUser = {
  userId: string;
  role: string;
};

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
    return { userId: identity.userId, role: identity.role };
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

  private toItemView(item: ItemRow) {
    return {
      ...item,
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

  private async findDuplicate(
    tx: Prisma.TransactionClient,
    requestId: string,
  ): Promise<TransactionRow | null> {
    return tx.inventoryTransaction.findUnique({
      where: { requestId },
      include: transactionInclude,
    });
  }

  private async findByRequestId(
    requestId: string,
  ): Promise<TransactionRow | null> {
    return this.prisma.inventoryTransaction.findUnique({
      where: { requestId },
      include: transactionInclude,
    });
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
   * Runs one ledger entry with requestId idempotency.
   *
   * - A duplicate pre-check returns the original row without touching stock.
   * - Unique violations happen after the stock change inside the same
   *   transaction, so the whole transaction rolls back before the original row
   *   is fetched outside it.
   * - Conditional updates that match zero rows re-check requestId before
   *   throwing, which is what makes two concurrent identical issues/returns
   *   return the same row while changing stock once.
   */
  private async executeLedgerTransaction(
    requestId: string,
    work: (tx: Prisma.TransactionClient) => Promise<LedgerResult>,
  ) {
    const existing = await this.findByRequestId(requestId);
    if (existing) return this.toTransactionView(existing);

    let result: LedgerResult;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const duplicate = await this.findDuplicate(tx, requestId);
        if (duplicate) return { row: duplicate, lowStock: null };
        return work(tx);
      });
    } catch (err) {
      if (this.isUniqueError(err)) {
        const original = await this.findByRequestId(requestId);
        if (original) return this.toTransactionView(original);
        throw new ConflictException('requestId has already been used');
      }
      throw err;
    }

    if (result.lowStock) {
      await this.notifyLowStock(result.lowStock);
    }
    return this.toTransactionView(result.row);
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

  async listStaff(): Promise<Array<{ id: string; name: string | null }>> {
    const rows = await this.prisma.user.findMany({
      where: { isActive: true, role: { in: ['Teacher', 'Admin'] } },
      select: { id: true, details: { select: { name: true } } },
    });
    return rows
      .map((row) => ({ id: row.id, name: row.details?.name ?? null }))
      .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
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

  async listItems(query: InventoryItemQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const conditions: Prisma.Sql[] = [];

    if (query.search?.trim()) {
      const like = `%${query.search.trim()}%`;
      conditions.push(Prisma.sql`(
        i."name" ILIKE ${like}
        OR COALESCE(i."location", '') ILIKE ${like}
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

    const rows = await this.prisma.inventoryItem.findMany({
      where: { id: { in: ids } },
      include: itemInclude,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return {
      items: ids
        .map((id) => byId.get(id))
        .filter((row): row is ItemRow => row !== undefined)
        .map((row) => this.toItemView(row)),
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
    return this.toItemView(item);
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
          location: this.optionalText(dto.location),
        },
        include: itemInclude,
      });
      return this.toItemView(item);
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
    if (dto.location !== undefined)
      data.location = this.optionalText(dto.location);

    try {
      const item = await this.prisma.inventoryItem.update({
        where: { id },
        data,
        include: itemInclude,
      });
      return this.toItemView(item);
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
    return this.executeLedgerTransaction(dto.requestId, async (tx) => {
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
        const duplicate = await this.findDuplicate(tx, dto.requestId);
        if (duplicate) return { row: duplicate, lowStock: null };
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
        },
        include: transactionInclude,
      });
      return { row, lowStock: null };
    });
  }

  async issue(dto: IssueInventoryDto, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    return this.executeLedgerTransaction(dto.requestId, async (tx) => {
      const issuedToId = dto.issuedToId ?? null;
      const issuedToPlace = this.optionalText(dto.issuedToPlace);
      if (!issuedToId && !issuedToPlace) {
        throw new BadRequestException(
          'issuedToId or issuedToPlace is required',
        );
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

      const stock = await this.decrementStock(
        tx,
        dto.itemId,
        dto.quantity,
        true,
      );
      if (!stock) {
        const duplicate = await this.findDuplicate(tx, dto.requestId);
        if (duplicate) return { row: duplicate, lowStock: null };
        return this.throwDecrementFailure(tx, dto.itemId, dto.quantity, true);
      }

      const row = await tx.inventoryTransaction.create({
        data: {
          itemId: dto.itemId,
          type: InventoryTransactionType.Issue,
          delta: -dto.quantity,
          issuedToId,
          issuedToPlace,
          note: this.optionalText(dto.note),
          recordedById: actor.userId,
          requestId: dto.requestId,
        },
        include: transactionInclude,
      });
      return { row, lowStock: this.crossingFor(stock, dto.quantity) };
    });
  }

  async returnTransaction(dto: ReturnInventoryDto, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    return this.executeLedgerTransaction(dto.requestId, async (tx) => {
      const updated = await tx.$queryRaw<IssueUpdateRow[]>(Prisma.sql`
        UPDATE "InventoryTransaction"
        SET "returnedQuantity" = "returnedQuantity" + ${dto.quantity}
        WHERE "id" = ${dto.issueId}
          AND "type" = 'Issue'::"InventoryTransactionType"
          AND "returnedQuantity" + ${dto.quantity} <= -"delta"
        RETURNING "id", "itemId", "delta", "returnedQuantity"
      `);
      const issue = updated[0];

      if (!issue) {
        const duplicate = await this.findDuplicate(tx, dto.requestId);
        if (duplicate) return { row: duplicate, lowStock: null };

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
        const remaining = -existingIssue.delta - existingIssue.returnedQuantity;
        if (remaining <= 0) {
          throw new ConflictException('Issue has already been fully returned');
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
          note: this.optionalText(dto.note),
          recordedById: actor.userId,
          requestId: dto.requestId,
        },
        include: transactionInclude,
      });
      return { row, lowStock: null };
    });
  }

  async writeOff(dto: WriteOffInventoryDto, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    return this.executeLedgerTransaction(dto.requestId, async (tx) => {
      const note = this.requiredNote(dto.note);
      const stock = await this.decrementStock(
        tx,
        dto.itemId,
        dto.quantity,
        false,
      );
      if (!stock) {
        const duplicate = await this.findDuplicate(tx, dto.requestId);
        if (duplicate) return { row: duplicate, lowStock: null };
        return this.throwDecrementFailure(tx, dto.itemId, dto.quantity, false);
      }

      const row = await tx.inventoryTransaction.create({
        data: {
          itemId: dto.itemId,
          type: InventoryTransactionType.WriteOff,
          delta: -dto.quantity,
          note,
          recordedById: actor.userId,
          requestId: dto.requestId,
        },
        include: transactionInclude,
      });
      return { row, lowStock: this.crossingFor(stock, dto.quantity) };
    });
  }

  async adjust(dto: AdjustInventoryDto, userRef: UserRef) {
    const actor = await this.resolveActingUser(userRef);
    return this.executeLedgerTransaction(dto.requestId, async (tx) => {
      const note = this.requiredNote(dto.note);
      if (dto.quantity === 0) {
        throw new BadRequestException('Adjustment quantity must not be zero');
      }

      if (dto.quantity > 0) {
        const stock = await this.incrementStock(
          tx,
          dto.itemId,
          dto.quantity,
          false,
        );
        if (!stock) {
          const duplicate = await this.findDuplicate(tx, dto.requestId);
          if (duplicate) return { row: duplicate, lowStock: null };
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
          },
          include: transactionInclude,
        });
        return { row, lowStock: null };
      }

      const amount = -dto.quantity;
      const stock = await this.decrementStock(tx, dto.itemId, amount, false);
      if (!stock) {
        const duplicate = await this.findDuplicate(tx, dto.requestId);
        if (duplicate) return { row: duplicate, lowStock: null };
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
        },
        include: transactionInclude,
      });
      return { row, lowStock: this.crossingFor(stock, amount) };
    });
  }

  async listTransactions(query: InventoryTransactionQueryDto) {
    this.assertValidDateRange(query.from, query.to);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.InventoryTransactionWhereInput = {};
    if (query.itemId) where.itemId = query.itemId;
    if (query.type) where.type = query.type;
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
