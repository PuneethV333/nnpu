import { useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { friendlyErrorMessage } from '@/lib/queryRetry';
import type { SetupHoliday } from '@/types/yearSetup';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  IconButton,
  Input,
  Pill,
} from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;
const MAX_SECTIONS = 26;

const previewNames = (prefix: 'SCI' | 'COM', count: number): string => {
  if (count <= 0) return 'None';
  const names = Array.from(
    { length: Math.min(count, 4) },
    (_, i) => `1-${prefix}-${LETTERS[i]}`,
  );
  return count > 4
    ? `${names.join(', ')} … 1-${prefix}-${LETTERS[count - 1]}`
    : names.join(', ');
};

const CountStepper = ({
  label,
  value,
  onChange,
  preview,
  accent,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  preview: string;
  accent: string;
  disabled?: boolean;
}) => (
  <div className="flex items-center justify-between gap-3 py-3">
    <div className="min-w-0 flex-1">
      <p className="text-[15px] font-semibold text-primary">{label}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{preview}</p>
    </div>
    <div className="flex shrink-0 items-center gap-2.5">
      <IconButton
        label={`Decrease ${label}`}
        disabled={disabled || value <= 0}
        onClick={() => onChange(Math.max(0, value - 1))}
      >
        <Minus className="size-4" aria-hidden="true" />
      </IconButton>
      <span
        className="min-w-[26px] text-center text-lg font-bold tabular-nums"
        style={{ color: accent }}
      >
        {value}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={disabled || value >= MAX_SECTIONS}
        onClick={() => onChange(Math.min(MAX_SECTIONS, value + 1))}
        className="grid size-9 shrink-0 place-items-center rounded-full border text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-35"
        style={{ backgroundColor: accent, borderColor: accent }}
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  </div>
);

const AddHolidayModal = ({
  year,
  existingDates,
  onAdd,
  onClose,
}: {
  year: number;
  existingDates: Set<string>;
  onAdd: (holiday: SetupHoliday) => void;
  onClose: () => void;
}) => {
  const [date, setDate] = useState(`${year}-01-01`);
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const trimmed = label.trim();
    if (!date || !date.startsWith(`${year}-`)) {
      setError(`Pick a date inside ${year}.`);
      return;
    }
    if (existingDates.has(date)) {
      setError(`${date} is already in the holiday list.`);
      return;
    }
    if (!trimmed) {
      setError('Enter a name for this holiday.');
      return;
    }
    onAdd({ date, label: trimmed });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add government holiday"
      subtitle={`Year ${year}`}
      size="sm"
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Plus} className="flex-1" onClick={submit}>
            Add holiday
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <FieldLabel htmlFor="holiday-date">Date</FieldLabel>
          <Input
            id="holiday-date"
            type="date"
            min={`${year}-01-01`}
            max={`${year}-12-31`}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setError(null);
            }}
          />
        </div>
        <div>
          <FieldLabel htmlFor="holiday-name">Holiday name</FieldLabel>
          <Input
            id="holiday-name"
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
              setError(null);
            }}
            placeholder="e.g. Karnataka Rajyotsava"
            maxLength={100}
          />
        </div>
        {error ? (
          <p role="alert" className="text-xs leading-4 text-destructive-strong">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
};

export const SetupConfigureStep = ({
  year,
  onChangeYear,
  scienceSections,
  onChangeScience,
  commerceSections,
  onChangeCommerce,
  copyStaffing,
  onChangeCopyStaffing,
  holidays,
  onChangeHolidays,
  submitting,
  error,
  onSubmit,
}: {
  year: number;
  onChangeYear: (next: number) => void;
  scienceSections: number;
  onChangeScience: (next: number) => void;
  commerceSections: number;
  onChangeCommerce: (next: number) => void;
  copyStaffing: boolean;
  onChangeCopyStaffing: (next: boolean) => void;
  holidays: SetupHoliday[];
  onChangeHolidays: (next: SetupHoliday[]) => void;
  submitting: boolean;
  error: unknown;
  onSubmit: () => void;
}) => {
  const [addingHoliday, setAddingHoliday] = useState(false);
  const existingDates = new Set(holidays.map((h) => h.date));
  const yearLabel = `${year}-${String(year + 1).slice(-2)}`;

  const removeHoliday = (date: string) => {
    onChangeHolidays(holidays.filter((h) => h.date !== date));
  };

  const addHoliday = (holiday: SetupHoliday) => {
    onChangeHolidays(
      [...holidays, holiday].sort((a, b) => a.date.localeCompare(b.date)),
    );
    setAddingHoliday(false);
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-primary">
          1. Configure {yearLabel}
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Set up the new academic year, 1st PUC sections, and calendar in one
          step. You can review the calendar and build timetables right after.
        </p>
      </div>

      <Card>
        <FieldLabel>Academic year</FieldLabel>
        <div className="flex items-center justify-between gap-3">
          <IconButton
            label="Previous year"
            disabled={year <= MIN_YEAR || submitting}
            onClick={() => onChangeYear(Math.max(MIN_YEAR, year - 1))}
          >
            <ChevronLeft className="size-[18px]" aria-hidden="true" />
          </IconButton>

          <div className="text-center">
            <p className="text-xl font-bold text-primary tabular-nums">
              {year}
            </p>
            <p className="text-xs text-muted-foreground">
              Academic session {yearLabel}
            </p>
          </div>

          <IconButton
            label="Next year"
            disabled={year >= MAX_YEAR || submitting}
            onClick={() => onChangeYear(Math.min(MAX_YEAR, year + 1))}
          >
            <ChevronRight className="size-[18px]" aria-hidden="true" />
          </IconButton>
        </div>
      </Card>

      <Card className="py-2">
        <FieldLabel>1st PUC sections</FieldLabel>
        <CountStepper
          label="Science sections"
          value={scienceSections}
          onChange={onChangeScience}
          preview={previewNames('SCI', scienceSections)}
          accent="#2563EB"
          disabled={submitting}
        />
        <div className="h-px bg-muted" />
        <CountStepper
          label="Commerce sections"
          value={commerceSections}
          onChange={onChangeCommerce}
          preview={previewNames('COM', commerceSections)}
          accent="#7C3AED"
          disabled={submitting}
        />
        <p className="pt-1 pb-2 text-[11px] leading-4 text-subtle">
          2nd PUC sections are created automatically when you promote students
          in Manage College → Year-end.
        </p>
      </Card>

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-primary">
              Copy subjects &amp; teachers
            </p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              For newly created sections, copy staffing from last year&apos;s
              matching section so you can build timetables right away. Class
              teachers are not copied.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={copyStaffing}
            aria-label="Copy subjects and teachers"
            disabled={submitting}
            onClick={() => onChangeCopyStaffing(!copyStaffing)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${
              copyStaffing ? 'bg-accent' : 'bg-border'
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${
                copyStaffing ? 'left-[22px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>
      </Card>

      <Card>
        <div className="mb-2 flex items-center justify-between gap-2">
          <FieldLabel className="mb-0">Government holidays</FieldLabel>
          <button
            type="button"
            onClick={() => setAddingHoliday(true)}
            disabled={submitting}
            className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent transition hover:bg-[#DBEAFE] disabled:opacity-50"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add
          </button>
        </div>
        <p className="mb-3 text-xs leading-5 text-muted-foreground">
          Calendar days from 1 Jan {year} through the new academic year&apos;s
          end (or 31 Dec {year}, whichever is later) are marked Working except
          Sundays (Weekend) and the holidays below. Existing calendar days are
          never overwritten.
        </p>

        {holidays.length === 0 ? (
          <p className="py-2 text-xs italic text-subtle">
            No holidays selected. You can still add them later on the Calendar
            screen.
          </p>
        ) : (
          <div className="space-y-2">
            {holidays.map((holiday) => (
              <div
                key={holiday.date}
                className="flex items-center justify-between gap-2 rounded-xl border border-muted bg-surface px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-primary">
                    {holiday.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {holiday.date}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Pill label="Holiday" color="#D97706" />
                  <button
                    type="button"
                    aria-label={`Remove ${holiday.label}`}
                    disabled={submitting}
                    onClick={() => removeHoliday(holiday.date)}
                    className="grid size-7 place-items-center rounded-full text-subtle transition hover:bg-muted hover:text-label disabled:opacity-50"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {error ? (
        <Banner tone="danger" title="Couldn't create year">
          {friendlyErrorMessage(error, 'Please check the details and retry.')}
        </Banner>
      ) : null}

      <Button
        icon={Check}
        size="lg"
        onClick={onSubmit}
        loading={submitting}
        className="w-full"
      >
        Create {year} &amp; generate calendar
      </Button>

      {addingHoliday ? (
        <AddHolidayModal
          year={year}
          existingDates={existingDates}
          onAdd={addHoliday}
          onClose={() => setAddingHoliday(false)}
        />
      ) : null}
    </div>
  );
};
