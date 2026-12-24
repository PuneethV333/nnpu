import { Link } from 'react-router-dom';
import { ArrowRight, Calendar } from 'lucide-react';
import type { SetupYearResult } from '@/types/yearSetup';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Pill,
} from '@/components/ui/Primitives';

export const SetupCalendarSummaryStep = ({
  result,
  onContinue,
}: {
  result: SetupYearResult;
  onContinue: () => void;
}) => {
  const { academicYear, calendar, createdSections, existingSections } = result;
  const calendarEnd =
    academicYear.endDate > `${calendar.year}-12-31`
      ? academicYear.endDate
      : `${calendar.year}-12-31`;
  const holidayCount = calendar.holidaysApplied.length;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-primary">
          2. {academicYear.label} is ready
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Review the calendar summary below, then move on to build timetables
          for your sections.
        </p>
      </div>

      <Banner
        tone="success"
        title={
          academicYear.created
            ? `Created academic year ${academicYear.label}`
            : `Updated academic year ${academicYear.label}`
        }
      >
        {`Calendar days from 1 Jan ${calendar.year} through ${calendarEnd} were checked: ${calendar.created} created, ${calendar.existing} already existed and were kept unchanged. Sundays are Weekend and ${holidayCount} government holiday${holidayCount === 1 ? '' : 's'} applied.`}
      </Banner>

      <Card>
        <FieldLabel>Government holidays applied</FieldLabel>
        {calendar.holidaysApplied.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No holidays were marked in this run.
          </p>
        ) : (
          <div className="space-y-2">
            {calendar.holidaysApplied.map((holiday) => (
              <div
                key={holiday.date}
                className="flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-primary">
                    {holiday.label}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {holiday.date}
                  </p>
                </div>
                <Pill label="Holiday" color="#D97706" />
              </div>
            ))}
          </div>
        )}
        <Link
          to="/calendar-admin"
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-label transition hover:bg-muted"
        >
          <Calendar className="size-4" aria-hidden="true" />
          Review or edit calendar
        </Link>
      </Card>

      <Card>
        <FieldLabel>Sections created ({createdSections.length})</FieldLabel>
        {createdSections.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No new sections were added (matching sections already existed).
          </p>
        ) : (
          <div className="space-y-2">
            {createdSections.map((section) => (
              <div
                key={section.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-muted bg-surface px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-primary">
                    {section.name}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {section.copiedSubjects !== undefined
                      ? `Copied ${section.copiedSubjects} subject${section.copiedSubjects === 1 ? '' : 's'}, ${section.copiedTeachers ?? 0} teacher link${(section.copiedTeachers ?? 0) === 1 ? '' : 's'}`
                      : section.subjectCount > 0
                        ? `${section.subjectCount} subject${section.subjectCount === 1 ? '' : 's'} assigned`
                        : 'No subjects assigned yet'}
                  </p>
                </div>
                {section.stream ? (
                  <Pill
                    label={section.stream}
                    color={
                      section.stream === 'Science' ? '#2563EB' : '#7C3AED'
                    }
                  />
                ) : null}
              </div>
            ))}
          </div>
        )}
        {existingSections.length > 0 ? (
          <p className="mt-3 text-xs text-subtle">
            {existingSections.length} existing section
            {existingSections.length === 1 ? '' : 's'} in {academicYear.label}{' '}
            will also be shown in the timetable step.
          </p>
        ) : null}
      </Card>

      <Button
        icon={ArrowRight}
        size="lg"
        onClick={onContinue}
        className="w-full"
      >
        Next: Create timetables
      </Button>
    </div>
  );
};
