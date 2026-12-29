import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { LibraryAccessGuard } from './library-access.guard';

describe('LibraryAccessGuard', () => {
  let prisma: { user: { findUnique: jest.Mock } };
  let guard: LibraryAccessGuard;

  const contextFor = (user: unknown): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    prisma = { user: { findUnique: jest.fn() } };
    guard = new LibraryAccessGuard(prisma as unknown as PrismaService);
  });

  it.each([
    { role: 'Student', isActive: true, isLibrarian: false },
    { role: 'Admin', isActive: true, isLibrarian: false },
    { role: 'Teacher', isActive: true, isLibrarian: true },
  ])('allows an active $role (isLibrarian=$isLibrarian)', async (row) => {
    prisma.user.findUnique.mockResolvedValue(row);

    await expect(
      guard.canActivate(contextFor({ userId: 'user-1' })),
    ).resolves.toBe(true);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      select: { role: true, isActive: true, isLibrarian: true },
    });
  });

  it('rejects a non-librarian teacher, even if the token claims Admin', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      isLibrarian: false,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'teacher-1', role: 'Admin' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a deactivated student or librarian', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Student',
      isActive: false,
      isLibrarian: false,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'student-1' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a request without a resolved user id', async () => {
    await expect(
      guard.canActivate(contextFor({ role: 'Student' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});
