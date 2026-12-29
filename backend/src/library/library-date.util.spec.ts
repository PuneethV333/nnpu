import {
  addLibraryDays,
  diffLibraryDays,
  endOfIstDay,
  formatLibraryDate,
  holdExpiresAt,
  holdExpiryDate,
  isLibraryOverdue,
  libraryDaysOverdue,
  libraryToday,
  parseLibraryDate,
} from './library-date.util';

describe('library date helpers (Asia/Kolkata)', () => {
  it('keeps the same IST calendar date between 00:00 and 05:30 IST', () => {
    // 2026-01-09T18:30:00Z is exactly 2026-01-10 00:00 IST.
    const atMidnight = new Date('2026-01-09T18:30:00.000Z');
    // 2026-01-09T23:59:59Z is 2026-01-10 05:29:59 IST.
    const before0530 = new Date('2026-01-09T23:59:59.000Z');

    expect(formatLibraryDate(libraryToday(atMidnight))).toBe('2026-01-10');
    expect(formatLibraryDate(libraryToday(before0530))).toBe('2026-01-10');

    // 2026-01-10T00:00:00Z is 05:30 IST, still 2026-01-10.
    const at0530 = new Date('2026-01-10T00:00:00.000Z');
    expect(formatLibraryDate(libraryToday(at0530))).toBe('2026-01-10');

    // 18:30Z is midnight IST of the next day.
    const nextMidnight = new Date('2026-01-10T18:30:00.000Z');
    expect(formatLibraryDate(libraryToday(nextMidnight))).toBe('2026-01-11');
  });

  it('adds and diffs calendar days without local-time or DST drift', () => {
    const start = parseLibraryDate('2026-01-10');
    const plusSeven = addLibraryDays(start, 7);

    expect(plusSeven.toISOString()).toBe('2026-01-17T00:00:00.000Z');
    expect(diffLibraryDays(plusSeven, start)).toBe(7);
    expect(diffLibraryDays(start, plusSeven)).toBe(-7);
  });

  it('treats a book as due until the IST day ends, then overdue', () => {
    const due = parseLibraryDate('2026-01-10');
    const lastSecond = new Date('2026-01-10T18:29:59.000Z'); // 23:59:59 IST
    const nextMidnight = new Date('2026-01-10T18:30:00.000Z'); // 00:00 IST Jan 11

    expect(isLibraryOverdue(due, lastSecond)).toBe(false);
    expect(libraryDaysOverdue(due, lastSecond)).toBe(0);

    // UTC is still Jan 10 here, but IST has rolled over to Jan 11.
    expect(isLibraryOverdue(due, nextMidnight)).toBe(true);
    expect(libraryDaysOverdue(due, nextMidnight)).toBe(1);
    expect(libraryDaysOverdue(due, new Date('2026-01-11T18:30:00.000Z'))).toBe(
      2,
    );
  });

  it('computes hold expiry as the end of the IST day holdDays from today', () => {
    const today = parseLibraryDate('2026-01-10');
    const expiresAt = holdExpiresAt(today, 2);
    const midnightExclusive = endOfIstDay(parseLibraryDate('2026-01-12'));

    expect(expiresAt.toISOString()).toBe('2026-01-12T18:30:00.000Z');
    expect(expiresAt.getTime()).toBe(midnightExclusive.getTime());

    // One millisecond before the boundary is still 2026-01-12 in IST.
    expect(
      formatLibraryDate(libraryToday(new Date(expiresAt.getTime() - 1))),
    ).toBe('2026-01-12');
    expect(holdExpiryDate(expiresAt)).toBe('2026-01-12');
  });
});
