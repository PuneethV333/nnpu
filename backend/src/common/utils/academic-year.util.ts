import type { PrismaService } from '@/prisma/prisma.service';
import { zonedToday } from './date.util';

/**
 * Resolves the academic year that current operations belong to.
 *
 * Prefers the year whose date span contains the school's today; during a
 * summer gap (after the old year ended, before the next one starts) it falls
 * back to the most recently started year rather than surfacing an upcoming
 * year's sections early.
 *
 * Deliberately `zonedToday()`, not `new Date()`: AcademicYear start/end are
 * `@db.Date` columns stored as UTC midnight, and onboarding already uses this
 * same definition when placing a new student.
 */
export const resolveCurrentAcademicYearId = async (
  prisma: Pick<PrismaService, 'academicYear'>,
): Promise<string | null> => {
  const today = zonedToday();

  const active = await prisma.academicYear.findFirst({
    where: {
      startDate: { lte: today },
      endDate: { gte: today },
    },
    orderBy: { startDate: 'desc' },
    select: { id: true },
  });
  if (active) return active.id;

  const latestStarted = await prisma.academicYear.findFirst({
    where: { startDate: { lte: today } },
    orderBy: { startDate: 'desc' },
    select: { id: true },
  });
  return latestStarted?.id ?? null;
};
