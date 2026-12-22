/* eslint-disable @typescript-eslint/no-unsafe-assignment */
// Jest's `expect.objectContaining` / `expect.any` are typed `any`, so asserting
// a partial shape trips no-unsafe-assignment on every field. Same allowance the
// other specs here take; the assertion is still exact at runtime.
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { UsersService } from './users.service';
import type { PassOutStudentsDto } from './dto';
import { PrismaService } from '@/prisma/prisma.service';
import { RedisService } from '@/redis/redis.service';
import { MailService } from '@/mail/mail.service';
import { LoggerService } from '@/logger/logger.service';
import { AppConstants } from '@/common/constants/app.constants';

const mockAppConstants = {
  attendanceEditGraceDays: 1,
  defaultPassword: 'nnpu123',
  unlinkedPendingTtlMs: 120_000,
  linkedPendingTtlMs: 1_800_000,
};

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      count: jest.Mock;
    };
    auth: { findUnique: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    personalDetails: { updateMany: jest.Mock };
    refreshToken: { deleteMany: jest.Mock };
    section: { findUnique: jest.Mock; findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let redis: { delPattern: jest.Mock; delMany: jest.Mock };
  let mail: { send: jest.Mock };
  let logger: {
    log: jest.Mock;
    warn: jest.Mock;
    error: jest.Mock;
    verbose: jest.Mock;
  };

  const tx = {
    user: { update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
    auth: { update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    refreshToken: { deleteMany: jest.fn() },
    deviceToken: { deleteMany: jest.fn() },
    feeStructure: { findUnique: jest.fn() },
    invoice: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      create: jest.fn(),
    },
    payment: { deleteMany: jest.fn() },
  };

  const student = (over: Record<string, unknown> = {}) => ({
    id: 'student-1',
    role: 'Student',
    isActive: true,
    sectionId: 'section-a',
    section: { id: 'section-a', academicYearId: 'ay-1' },
    combination: { idCode: 'PCMB', stream: 'Science' },
    auth: { authId: 'nnpu1SB26KA001' },
    details: { name: 'Asha', email: 'asha@example.com' },
    ...over,
  });

  beforeEach(async () => {
    jest.clearAllMocks();

    logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      verbose: jest.fn(),
    };

    tx.user.update.mockResolvedValue({});
    tx.auth.update.mockResolvedValue({});
    tx.auth.updateMany.mockResolvedValue({ count: 1 });
    tx.refreshToken.deleteMany.mockResolvedValue({ count: 2 });
    tx.deviceToken.deleteMany.mockResolvedValue({ count: 1 });
    tx.feeStructure.findUnique.mockResolvedValue(null);
    tx.invoice.findFirst.mockResolvedValue(null);
    tx.invoice.findUnique.mockResolvedValue(null);
    tx.invoice.update.mockResolvedValue({});
    tx.invoice.delete.mockResolvedValue({});
    tx.invoice.create.mockResolvedValue({});
    tx.payment.deleteMany.mockResolvedValue({ count: 0 });

    prisma = {
      user: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({}),
        count: jest.fn().mockResolvedValue(0),
      },
      auth: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
      personalDetails: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      refreshToken: { deleteMany: jest.fn() },
      section: { findUnique: jest.fn(), findMany: jest.fn() },
      $transaction: jest
        .fn()
        .mockImplementation((cb: (t: unknown) => unknown) => cb(tx)),
    };
    redis = {
      delPattern: jest.fn().mockResolvedValue(1),
      delMany: jest.fn().mockResolvedValue(1),
    };
    mail = { send: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prisma },
        { provide: RedisService, useValue: redis },
        { provide: MailService, useValue: mail },
        {
          provide: LoggerService,
          useValue: logger,
        },
        { provide: AppConstants, useValue: mockAppConstants },
      ],
    }).compile();

    service = module.get(UsersService);
  });

  describe('updateMyProfilePic', () => {
    const PIC =
      'https://res.cloudinary.com/demo/image/upload/v1/profile-pics/a.jpg';

    it('writes the url and clears the profile and roster caches for a student', async () => {
      prisma.auth.findUnique.mockResolvedValue({
        userId: 'student-1',
        user: { role: 'Student' },
      });
      prisma.personalDetails.updateMany.mockResolvedValue({ count: 1 });

      await service.updateMyProfilePic('auth-1', PIC);

      expect(prisma.personalDetails.updateMany).toHaveBeenCalledWith({
        where: { userId: 'student-1' },
        data: { profilePic: PIC },
      });
      expect(redis.delPattern).toHaveBeenCalledWith('me:auth-1');
      expect(redis.delPattern).toHaveBeenCalledWith('attendance:*');
    });
  });

  describe('passOutStudents', () => {
    const SEC_A = 'section-a';
    const SEC_B = 'section-b';

    const bulkStudent = (
      id: string,
      sectionId: string,
      authId: string,
      over: Record<string, unknown> = {},
    ) => ({
      id,
      role: 'Student',
      isActive: true,
      sectionId,
      auth: { authId },
      details: { name: `Student ${id}` },
      ...over,
    });

    const dto = (sections: string[], over: Partial<PassOutStudentsDto> = {}) => ({
      sections: sections.map((sectionId) => ({ sectionId })),
      ...over,
    });

    it('deactivates students and revokes their sessions', async () => {
      prisma.user.findMany.mockResolvedValue([
        bulkStudent('s1', SEC_A, 'nnpu1SB26KA001'),
        bulkStudent('s2', SEC_A, 'nnpu1SB26KA002'),
      ]);
      prisma.section.findMany.mockResolvedValue([
        { id: SEC_A, name: '2-SCI-A', classTeacherId: null },
      ]);

      const result = await service.passOutStudents(dto([SEC_A]));

      expect(result.deactivated).toBe(2);
      expect(tx.user.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['s1', 's2'] }, isActive: true },
        data: { isActive: false },
      });
      expect(tx.auth.updateMany).toHaveBeenCalledWith({
        where: { authId: { in: ['nnpu1SB26KA001', 'nnpu1SB26KA002'] } },
        data: { tokenVersion: { increment: 1 } },
      });
      expect(tx.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { authId: { in: ['nnpu1SB26KA001', 'nnpu1SB26KA002'] } },
      });
      expect(tx.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: { in: ['s1', 's2'] } },
      });
      expect(redis.delMany).toHaveBeenCalledWith([
        'me:nnpu1SB26KA001',
        'me:nnpu1SB26KA002',
      ]);
    });

    it('clears the cached attendance roster', async () => {
      prisma.user.findMany.mockResolvedValue([bulkStudent('s1', SEC_A, 'a1')]);
      prisma.section.findMany.mockResolvedValue([
        { id: SEC_A, name: '2-SCI-A', classTeacherId: null },
      ]);

      await service.passOutStudents(dto([SEC_A]));

      expect(redis.delPattern).toHaveBeenCalledWith('attendance:*');
    });

    it('writes nothing on a dry run', async () => {
      prisma.user.findMany.mockResolvedValue([
        bulkStudent('s1', SEC_A, 'nnpu1SB26KA001'),
      ]);
      prisma.section.findMany.mockResolvedValue([
        { id: SEC_A, name: '2-SCI-A', classTeacherId: null },
      ]);

      const result = await service.passOutStudents(
        dto([SEC_A], { dryRun: true }),
      );

      expect(result).toMatchObject({ dryRun: true, deactivated: 0 });
      expect(result.sections[0]).toMatchObject({ passedOut: 1 });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(tx.user.updateMany).not.toHaveBeenCalled();
      expect(redis.delMany).not.toHaveBeenCalled();
      expect(redis.delPattern).not.toHaveBeenCalledWith('attendance:*');
    });

    it('passes out several sections in one call', async () => {
      prisma.user.findMany.mockResolvedValue([
        bulkStudent('s1', SEC_A, 'a1'),
        bulkStudent('s2', SEC_A, 'a2'),
        bulkStudent('s3', SEC_B, 'b1'),
      ]);
      prisma.section.findMany.mockResolvedValue([
        { id: SEC_A, name: '2-SCI-A', classTeacherId: null },
        { id: SEC_B, name: '2-COM-B', classTeacherId: null },
      ]);
      tx.user.updateMany.mockResolvedValue({ count: 3 });

      const result = await service.passOutStudents(dto([SEC_A, SEC_B]));

      expect(result.deactivated).toBe(3);
      expect(result.sections).toEqual([
        { sectionId: SEC_A, sectionName: '2-SCI-A', passedOut: 2 },
        { sectionId: SEC_B, sectionName: '2-COM-B', passedOut: 1 },
      ]);
    });

    it('counts already-inactive students instead of touching them', async () => {
      prisma.user.findMany.mockResolvedValue([
        bulkStudent('s1', SEC_A, 'a1'),
        bulkStudent('s2', SEC_A, 'a2', { isActive: false }),
      ]);
      prisma.section.findMany.mockResolvedValue([
        { id: SEC_A, name: '2-SCI-A', classTeacherId: null },
      ]);
      tx.user.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.passOutStudents(dto([SEC_A]));

      expect(result.deactivated).toBe(1);
      expect(result.alreadyInactive).toBe(1);
      expect(tx.user.updateMany).toHaveBeenCalledTimes(1);
    });

    it('reports class teachers as untouched', async () => {
      prisma.user.findMany
        .mockResolvedValueOnce([bulkStudent('s1', SEC_A, 'a1')])
        .mockResolvedValueOnce([
          { id: 'teacher-1', role: 'Teacher', isActive: true, details: { name: 'Ms. Rao' } },
        ]);
      prisma.section.findMany.mockResolvedValue([
        { id: SEC_A, name: '2-SCI-A', classTeacherId: 'teacher-1' },
      ]);

      const result = await service.passOutStudents(dto([SEC_A]));

      expect(result.classTeachersUntouched).toHaveLength(1);
      expect(result.classTeachersUntouched[0]).toMatchObject({
        name: 'Ms. Rao',
        reason: expect.stringContaining('class teacher'),
      });
    });
  });
});