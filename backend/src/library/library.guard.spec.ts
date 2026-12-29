import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { LibraryGuard } from './library.guard';
import { PrismaService } from '@/prisma/prisma.service';

describe('LibraryGuard', () => {
  let prisma: { user: { findUnique: jest.Mock } };
  let guard: LibraryGuard;

  const contextFor = (user: unknown): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    prisma = { user: { findUnique: jest.fn() } };
    guard = new LibraryGuard(prisma as unknown as PrismaService);
  });

  it('rejects an active Admin: admins manage policies, not the desk', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Admin',
      isActive: true,
      isLibrarian: true,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'admin-1', role: 'Admin' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'admin-1' },
      select: { role: true, isActive: true, isLibrarian: true },
    });
  });

  it('allows an active teacher whose isLibrarian flag is set in the database', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      isLibrarian: true,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'teacher-1' })),
    ).resolves.toBe(true);
  });

  it('rejects a teacher without the flag, even if the token claims Admin', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: true,
      isLibrarian: false,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'teacher-1', role: 'Admin' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a deactivated librarian teacher', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Teacher',
      isActive: false,
      isLibrarian: true,
    });

    await expect(
      guard.canActivate(contextFor({ userId: 'teacher-1' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects students', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'Student',
      isActive: true,
      isLibrarian: false,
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
