import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AnnouncementService } from './announcement.service';
import { PrismaService } from '@/prisma/prisma.service';
import { AnnouncementRedisService } from '@/redis/redis.service';
import { LoggerService } from '@/logger/logger.service';
import { NotificationService } from '@/notification/notification.service';
import { AnnouncementTypes } from '@/generated/prisma';
import {
  AnnouncementAudience,
  CreateAnnouncementDto,
} from './dto/create-announcement.dto';

describe('AnnouncementService writes', () => {
  let service: AnnouncementService;
  let prisma: {
    auth: { findUnique: jest.Mock };
    announcement: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
    };
    section: { findUnique: jest.Mock; findMany: jest.Mock };
    sectionSubjectTeacher: { findMany: jest.Mock };
  };
  let redis: { delPattern: jest.Mock; get: jest.Mock; set: jest.Mock };

  const authFor = (over: Record<string, unknown> = {}) => ({
    userId: 'admin-1',
    user: { role: 'Admin', schoolId: 'school-1', sectionId: null },
    ...over,
  });

  /**
   * Prisma's `create`/`update` mocks are untyped, so asserting through
   * `expect.objectContaining(...)` yields an `any` and trips
   * no-unsafe-assignment / no-unsafe-member-access. Capture the call argument
   * and re-type it narrowly instead, matching the sections/attendance specs.
   */
  const createData = (): Record<string, unknown> => {
    const mock = prisma.announcement.create as unknown as jest.Mock<
      unknown,
      [{ data: Record<string, unknown> }]
    >;
    return mock.mock.calls[0][0].data;
  };

  const updateData = (): Record<string, unknown> => {
    const mock = prisma.announcement.update as unknown as jest.Mock<
      unknown,
      [{ data: Record<string, unknown> }]
    >;
    return mock.mock.calls[0][0].data;
  };

  const dto = (
    over: Partial<CreateAnnouncementDto> = {},
  ): CreateAnnouncementDto => ({
    title: 'Holiday',
    body: 'Closed on the 15th.',
    type: 'Holiday',
    audience: AnnouncementAudience.School,
    ...over,
  });

  beforeEach(async () => {
    prisma = {
      auth: { findUnique: jest.fn().mockResolvedValue(authFor()) },
      announcement: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: 'ann-1',
            ...data,
            // `toLatest` reads author.details, which Prisma fills via the
            // include, so the mock must stand in for the joined row.
            author: { details: { name: 'Admin One', profilePic: null } },
          }),
        ),
        update: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: 'ann-1',
            ...data,
            // `toLatest` reads author.details, which Prisma fills via the
            // include, so the mock must stand in for the joined row.
            author: { details: { name: 'Admin One', profilePic: null } },
          }),
        ),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        delete: jest.fn().mockResolvedValue({ id: 'ann-1' }),
      },
      section: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      sectionSubjectTeacher: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    redis = {
      delPattern: jest.fn().mockResolvedValue(1),
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnnouncementService,
        { provide: PrismaService, useValue: prisma },
        { provide: AnnouncementRedisService, useValue: redis },
        {
          provide: NotificationService,
          useValue: { notifyUsers: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: LoggerService,
          useValue: {
            log: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
            verbose: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(AnnouncementService);
  });

  describe('create', () => {
    it('writes a school-wide post scoped to the author school', async () => {
      await service.create('admin-1', dto());

      expect(createData()).toMatchObject({
        schoolId: 'school-1',
        sectionId: null,
        authorId: 'admin-1',
      });
    });

    it('writes a global post with both ids null', async () => {
      // The read filter treats schoolId:null as "visible to everyone".
      await service.create(
        'admin-1',
        dto({ audience: AnnouncementAudience.Global }),
      );

      expect(createData()).toMatchObject({ schoolId: null, sectionId: null });
    });

    it('rejects a Section audience with no sectionId', async () => {
      await expect(
        service.create(
          'admin-1',
          dto({ audience: AnnouncementAudience.Section }),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.announcement.create).not.toHaveBeenCalled();
    });

    it('404s for an unknown section', async () => {
      prisma.section.findUnique.mockResolvedValue(null);

      await expect(
        service.create(
          'admin-1',
          dto({ audience: AnnouncementAudience.Section, sectionId: 'nope' }),
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('invalidates both cached read families', async () => {
      await service.create('admin-1', dto());

      // Read keys are audience-tagged, so no single key can be dropped.
      expect(redis.delPattern).toHaveBeenCalledWith('announcements:*');
      expect(redis.delPattern).toHaveBeenCalledWith('announcement:*');
    });

    it('does not fail the write when cache invalidation throws', async () => {
      redis.delPattern.mockRejectedValue(new Error('redis down'));

      await expect(service.create('admin-1', dto())).resolves.toBeDefined();
    });

    it('401s for an unknown auth', async () => {
      prisma.auth.findUnique.mockResolvedValue(null);

      await expect(service.create('admin-1', dto())).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('pins an Exam announcement and stores its end instant', async () => {
      const examEndsAt = new Date(Date.now() + 86_400_000).toISOString();

      const result = await service.create(
        'admin-1',
        dto({
          type: AnnouncementTypes.Exam,
          examEndsAt,
          isPinned: false,
        }),
      );

      expect(createData()).toMatchObject({
        type: AnnouncementTypes.Exam,
        isPinned: true,
        examEndsAt: new Date(examEndsAt),
      });
      expect(result.examEndsAt).toBe(examEndsAt);
      expect(result.isPinned).toBe(true);
    });

    it('rejects an Exam announcement without an end date', async () => {
      await expect(
        service.create('admin-1', dto({ type: AnnouncementTypes.Exam })),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.announcement.create).not.toHaveBeenCalled();
    });

    it('rejects an Exam announcement whose end date has passed', async () => {
      await expect(
        service.create(
          'admin-1',
          dto({
            type: AnnouncementTypes.Exam,
            examEndsAt: new Date(Date.now() - 60_000).toISOString(),
          }),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.announcement.create).not.toHaveBeenCalled();
    });

    it('rejects examEndsAt on a non-Exam announcement', async () => {
      await expect(
        service.create(
          'admin-1',
          dto({
            type: AnnouncementTypes.Holiday,
            examEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
          }),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.announcement.create).not.toHaveBeenCalled();
    });

    it('stores an optional Cloudinary image URL and returns it', async () => {
      const imageUrl =
        'https://res.cloudinary.com/demo/image/upload/v1/announcements/timetable.jpg';

      const result = await service.create('admin-1', dto({ imageUrl }));

      expect(createData()).toMatchObject({ imageUrl });
      expect(result.imageUrl).toBe(imageUrl);
    });

    it('defaults imageUrl to null when omitted', async () => {
      const result = await service.create('admin-1', dto());

      expect(createData()).toMatchObject({ imageUrl: null });
      expect(result.imageUrl).toBeNull();
    });
  });

  describe('update / remove authorization', () => {
    it('lets the author manage their own post', async () => {
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
      });

      await expect(
        service.update('admin-1', 'ann-1', {
          title: 'New',
        }),
      ).resolves.toBeDefined();
    });

    it('lets an admin of the same school manage it', async () => {
      prisma.auth.findUnique.mockResolvedValue(authFor({ userId: 'admin-2' }));
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
      });

      await expect(
        service.update('admin-2', 'ann-1', {
          title: 'New',
        }),
      ).resolves.toBeDefined();
    });

    it('refuses an admin from another school', async () => {
      prisma.auth.findUnique.mockResolvedValue(
        authFor({
          userId: 'admin-9',
          user: { role: 'Admin', schoolId: 'school-2' },
        }),
      );
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
      });

      // Otherwise one school's admin could rewrite another school's notices.
      await expect(
        service.update('admin-9', 'ann-1', {
          title: 'New',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.announcement.update).not.toHaveBeenCalled();
    });

    it('refuses a non-admin non-author', async () => {
      prisma.auth.findUnique.mockResolvedValue(
        authFor({
          userId: 'teacher-1',
          user: { role: 'Teacher', schoolId: 'school-1' },
        }),
      );
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: null,
      });

      await expect(
        service.update('teacher-1', 'ann-1', {
          title: 'New',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('404s for an unknown announcement', async () => {
      prisma.announcement.findUnique.mockResolvedValue(null);

      await expect(service.remove('admin-1', 'ann-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );

      expect(prisma.announcement.delete).not.toHaveBeenCalled();
    });

    it('applies the same checks to remove', async () => {
      prisma.auth.findUnique.mockResolvedValue(
        authFor({
          userId: 'admin-9',
          user: { role: 'Admin', schoolId: 'school-2' },
        }),
      );
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
      });

      await expect(service.remove('admin-9', 'ann-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.announcement.delete).not.toHaveBeenCalled();
    });
  });

  describe('update targeting', () => {
    beforeEach(() => {
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
      });
    });

    it('does not re-scope when only the title changes', async () => {
      // An unrelated edit must not silently re-target the post.
      await service.update('admin-1', 'ann-1', {
        title: 'New',
      });

      expect(updateData()).not.toHaveProperty('schoolId');
      expect(updateData()).not.toHaveProperty('sectionId');
    });

    it('re-sopes when audience is explicitly changed', async () => {
      await service.update('admin-1', 'ann-1', {
        audience: AnnouncementAudience.Global,
      });

      expect(updateData()).toMatchObject({ schoolId: null, sectionId: null });
      // Re-scoping alone must not clear a manual pin.
      expect(updateData()).not.toHaveProperty('isPinned');
    });

    it('rejects a sectionId sent without an audience change', async () => {
      await expect(
        service.update('admin-1', 'ann-1', {
          sectionId: 'section-1',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('requires examEndsAt when changing a post to Exam', async () => {
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
        type: AnnouncementTypes.Holiday,
        examEndsAt: null,
      });

      await expect(
        service.update('admin-1', 'ann-1', { type: AnnouncementTypes.Exam }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.announcement.update).not.toHaveBeenCalled();
    });

    it('pins an Exam announcement when changed to Exam with a date', async () => {
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
        type: AnnouncementTypes.Holiday,
        examEndsAt: null,
      });
      const examEndsAt = new Date(Date.now() + 86_400_000).toISOString();

      await service.update('admin-1', 'ann-1', {
        type: AnnouncementTypes.Exam,
        examEndsAt,
      });

      expect(updateData()).toMatchObject({
        type: AnnouncementTypes.Exam,
        examEndsAt: new Date(examEndsAt),
        isPinned: true,
      });
    });

    it('keeps an already-ended Exam unpinned when its title is edited', async () => {
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
        type: AnnouncementTypes.Exam,
        examEndsAt: new Date(Date.now() - 60_000),
      });

      await service.update('admin-1', 'ann-1', { title: 'Updated' });

      expect(updateData()['isPinned']).toBe(false);
    });

    it('pins an ended Exam again when its end date is moved forward', async () => {
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
        type: AnnouncementTypes.Exam,
        examEndsAt: new Date(Date.now() - 60_000),
      });
      const examEndsAt = new Date(Date.now() + 86_400_000).toISOString();

      await service.update('admin-1', 'ann-1', { examEndsAt });

      expect(updateData()).toMatchObject({
        examEndsAt: new Date(examEndsAt),
        isPinned: true,
      });
    });

    it('clears examEndsAt when an Exam is changed to another type', async () => {
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
        type: AnnouncementTypes.Exam,
        examEndsAt: new Date(Date.now() + 86_400_000),
      });

      await service.update('admin-1', 'ann-1', {
        type: AnnouncementTypes.Normal,
      });

      expect(updateData()).toMatchObject({
        type: AnnouncementTypes.Normal,
        examEndsAt: null,
        isPinned: false,
      });
    });
  });

  describe('imageUrl', () => {
    beforeEach(() => {
      prisma.announcement.findUnique.mockResolvedValue({
        authorId: 'admin-1',
        schoolId: 'school-1',
        type: AnnouncementTypes.Exam,
        examEndsAt: new Date(Date.now() + 86_400_000),
        imageUrl: null,
      });
    });

    it('stores a new image URL on update', async () => {
      const imageUrl =
        'https://res.cloudinary.com/demo/image/upload/v1/announcements/timetable.jpg';

      const result = await service.update('admin-1', 'ann-1', { imageUrl });

      expect(updateData()).toMatchObject({ imageUrl });
      expect(result.imageUrl).toBe(imageUrl);
    });

    it('clears imageUrl when null is sent', async () => {
      await service.update('admin-1', 'ann-1', { imageUrl: null });

      expect(updateData()).toMatchObject({ imageUrl: null });
    });

    it('leaves imageUrl untouched when omitted', async () => {
      await service.update('admin-1', 'ann-1', { title: 'Updated' });

      expect(updateData()).not.toHaveProperty('imageUrl');
    });
  });

  describe('unpinExpiredExams', () => {
    it('unpins only pinned Exams whose end date has passed', async () => {
      prisma.announcement.updateMany.mockResolvedValue({ count: 2 });

      await expect(service.unpinExpiredExams()).resolves.toEqual({
        unpinned: 2,
      });

      expect(prisma.announcement.updateMany).toHaveBeenCalledWith({
        where: {
          type: AnnouncementTypes.Exam,
          isPinned: true,
          examEndsAt: { lte: expect.any(Date) as Date },
        },
        data: { isPinned: false },
      });
      expect(redis.delPattern).toHaveBeenCalledWith('announcements:*');
      expect(redis.delPattern).toHaveBeenCalledWith('announcement:*');
    });

    it('does not invalidate caches when nothing needed unpinning', async () => {
      prisma.announcement.updateMany.mockResolvedValue({ count: 0 });

      await service.unpinExpiredExams();

      expect(redis.delPattern).not.toHaveBeenCalled();
    });
  });

  describe('audience scoping', () => {
    it('rejects a School-audience post when the admin has no schoolId', async () => {
      prisma.auth.findUnique.mockResolvedValue(
        authFor({ user: { role: 'Admin', schoolId: null, sectionId: null } }),
      );

      await expect(
        service.create(
          'admin-1',
          dto({ audience: AnnouncementAudience.School }),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.announcement.create).not.toHaveBeenCalled();
    });

    it('projects isPinned so clients can display and preserve it on edit', async () => {
      prisma.announcement.findMany.mockResolvedValue([
        {
          id: 'ann-1',
          title: 'Pinned notice',
          body: 'Read me',
          type: AnnouncementTypes.Normal,
          isPinned: true,
          examEndsAt: null,
          imageUrl: null,
          author: { details: { name: 'Admin One', profilePic: '' } },
        },
      ]);

      const result = await service.findLatest('admin-1');

      expect(result.data[0].isPinned).toBe(true);
    });

    it('includes class-teacher sections even with no subject assignments', async () => {
      prisma.auth.findUnique.mockResolvedValue(
        authFor({
          userId: 'teacher-1',
          user: { role: 'Teacher', schoolId: 'school-1', sectionId: null },
        }),
      );
      prisma.sectionSubjectTeacher.findMany.mockResolvedValue([]);
      prisma.section.findMany.mockResolvedValue([{ id: 'section-ct' }]);

      await service.findLatest('teacher-1');

      expect(prisma.announcement.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            AND: [
              { OR: [{ schoolId: null }, { schoolId: 'school-1' }] },
              {
                OR: [
                  { sectionId: null },
                  { sectionId: { in: ['section-ct'] } },
                ],
              },
            ],
          },
        }),
      );
    });
  });
});
