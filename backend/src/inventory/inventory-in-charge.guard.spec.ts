import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { InventoryInChargeGuard } from './inventory-in-charge.guard';
import { PrismaService } from '@/prisma/prisma.service';

describe('InventoryInChargeGuard', () => {
  let prisma: { user: { findUnique: jest.Mock } };
  let guard: InventoryInChargeGuard;

  const contextFor = (user: unknown): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    prisma = { user: { findUnique: jest.fn() } };
    guard = new InventoryInChargeGuard(prisma as unknown as PrismaService);
  });

  it('allows an active teacher with at least one assigned room', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      inventoryRooms: [{ id: 'room-1' }],
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'teacher-1', role: 'Teacher' })),
    ).resolves.toBe(true);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'teacher-1' },
      select: {
        role: true,
        isActive: true,
        inventoryRooms: { select: { id: true }, take: 1 },
      },
    });
  });

  it('rejects an active teacher with no room assigned', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      inventoryRooms: [],
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'teacher-1' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a deactivated teacher who still has a room assigned', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: false,
      inventoryRooms: [{ id: 'room-1' }],
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'teacher-1' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects an Admin even if they somehow hold a room assignment', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Admin',
      isActive: true,
      inventoryRooms: [{ id: 'room-1' }],
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'admin-1', role: 'Admin' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a student, a missing user and a request without a user id', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Student',
      isActive: true,
      inventoryRooms: [{ id: 'room-1' }],
    });
    await expect(
      guard.canActivate(contextFor({ userId: 'student-1' })),
    ).rejects.toBeInstanceOf(ForbiddenException);

    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      guard.canActivate(contextFor({ userId: 'ghost' })),
    ).rejects.toBeInstanceOf(ForbiddenException);

    prisma.user.findUnique.mockClear();
    await expect(
      guard.canActivate(contextFor({ role: 'Teacher' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});
