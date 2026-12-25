import { LoggerService } from '@/logger/logger.service';
import { PrismaService } from '@/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { AdminDashboard } from './types/dashboard.type';
import { DayType } from '@/generated/prisma';
import { toDayKey, zonedToday } from '@/common/utils/date.util';
import { resolveCurrentAcademicYearId } from '@/common/utils/academic-year.util';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
  ) {}

  async getAdminDashboard(): Promise<AdminDashboard> {
    this.logger.log('[dashboard-admin]');

    // The school day, not the UTC day. This file used to build "today" from
    // `new Date()` truncated to UTC midnight, which is only correct while UTC
    // and IST share a date. IST is UTC+5:30, so between 00:00 and 05:30 local
    // time the UTC date is still the previous one and the dashboard rendered
    // yesterday's attendance, calendar day and upcoming events.
    const today = zonedToday();

    // DELIBERATELY UNCACHED.
    //
    // This used to be cached for 300s under `dashboard:admin:<day>`, and
    // nothing ever invalidated it. Every number below is an aggregate over a
    // table that something else writes:
    //
    //   totalStudents    <- CSV import, pass-out, activate/deactivate, transfer
    //   markedToday      <- marking attendance (which clears `attendance:*`
    //                       but never this key)
    //   totalTeachers    <- onboarding staff creation
    //   pendingInvoices  <- Razorpay webhook / payment
    //   amountPending    <- the same
    //   today / events   <- calendar day overrides
    //
    // That is roughly ten write paths, so patching each one is a fix that
    // silently regresses the next time a new one is added — which is exactly
    // how this bug existed: someone forgot, and nobody noticed because stale
    // admin totals look like plausible numbers.
    //
    // The cost of not caching is seven indexed aggregate queries on a screen
    // an admin loads a few times a day. Paying that to be able to trust the
    // numbers is the right trade for this project: it is single-instance and
    // low-traffic (see the hosting constraint in AGENTS.md), and the whole
    // value of a dashboard is that it is current.
    //
    // `dashboard.service.spec.ts` asserts this stays true — if you want to
    // reintroduce a cache, it needs a version-stamped key that every writer
    // above bumps, not a TTL.
    const currentYearId = await resolveCurrentAcademicYearId(this.prisma);
    const currentYearSection = {
      academicYearId: currentYearId ?? '__no_current_year__',
    };

    const [
      calendarDay,
      totalStudents,
      markedToday,
      totalTeachers,
      pendingInvoiceCount,
      feeAggregate,
      upcomingEvents,
    ] = await Promise.all([
      this.prisma.academicCalendarDay.findUnique({
        where: { date: today },
      }),
      // Both sides of the attendance percentage must describe the same
      // cohort: students in the current academic year (not previous-year
      // sections that still hold an active account) and marks recorded for
      // those sections.
      this.prisma.user.count({
        where: {
          role: 'Student',
          isActive: true,
          section: currentYearSection,
        },
      }),
      this.prisma.attendance.count({
        where: {
          date: today,
          status: { not: 'NotMarked' },
          section: currentYearSection,
        },
      }),
      // Counted live rather than read off a stat table, so it cannot drift.
      // Replaces the old `pendingEnrollments` / `openDrives` pair, which both
      // counted rows in the Google Forms drive tables — with CSV imports there
      // is no equivalent "work waiting" state, because an import either lands
      // whole or not at all.
      this.prisma.user.count({ where: { role: 'Teacher', isActive: true } }),
      this.prisma.invoice.count({
        where: { status: { not: 'Paid' } },
      }),
      this.prisma.invoice.aggregate({
        where: { status: { not: 'Paid' } },
        _sum: { totalAmount: true, paidAmount: true },
      }),
      this.prisma.academicCalendarDay.findMany({
        where: { date: { gt: today }, type: { not: 'Working' } },
        orderBy: { date: 'asc' },
        take: 5,
      }),
    ]);

    const amountPending =
      (feeAggregate._sum.totalAmount ?? 0) -
      (feeAggregate._sum.paidAmount ?? 0);

    const percentage =
      totalStudents > 0
        ? Number(((markedToday / totalStudents) * 100).toFixed(2))
        : 0;

    const dashboard: AdminDashboard = {
      today: {
        date: toDayKey(today),
        type: calendarDay?.type ?? null,
        label: calendarDay?.label ?? null,
      },
      attendanceToday: {
        totalStudents,
        marked: markedToday,
        percentage,
      },
      totalTeachers,
      fees: {
        pendingInvoices: pendingInvoiceCount,
        amountPending,
      },
      upcomingEvents: upcomingEvents.map((d) => ({
        date: d.date,
        type: d.type,
        label: d.label,
      })),
    };

    return dashboard;
  }

  async getToday(): Promise<{
    date: string;
    type: DayType | null;
    label: string | null;
  }> {
    const today = zonedToday();
    const calendarDay = await this.prisma.academicCalendarDay.findUnique({
      where: { date: today },
    });

    return {
      date: toDayKey(today),
      type: calendarDay?.type ?? null,
      label: calendarDay?.label ?? null,
    };
  }
}
