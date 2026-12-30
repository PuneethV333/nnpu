import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { InventoryGuard } from './inventory.guard';
import { PrismaService } from '@/prisma/prisma.service';

describe('InventoryGuard', () => {
  let prisma: { user: { findUnique: jest.Mock } };
  let guard: InventoryGuard;

  const contextFor = (user: unknown): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    prisma = { user: { findUnique: jest.fn() } };
    guard = new InventoryGuard(prisma as unknown as PrismaService);
  });

  it('allows an active Admin', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Admin',
      isActive: true,
      isAccountant: false,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'admin-1', role: 'Admin' })),
    ).resolves.toBe(true);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'admin-1' },
      select: { role: true, isActive: true, isAccountant: true },
    });
  });

  it('allows an active accountant teacher', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      isAccountant: true,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'teacher-1' })),
    ).resolves.toBe(true);
  });

  it('rejects an ordinary teacher even if the token claims Admin', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      isAccountant: false,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'teacher-1', role: 'Admin' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a deactivated accountant teacher', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: false,
      isAccountant: true,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'teacher-1' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects students', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Student',
      isActive: true,
      isAccountant: false,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'student-1' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a request without a resolved user id', async () => {
    await expect(
      guard.canActivate(contextFor({ role: 'Admin' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});
