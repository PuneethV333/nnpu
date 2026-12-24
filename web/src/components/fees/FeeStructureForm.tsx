import { useMemo, useState } from 'react';
import { Plus, Save } from 'lucide-react';
import { useCreateFeeStructure, useUpdateFeeStructure } from '@/hooks/useFees';
import { useToast } from '@/hooks/useToast';
import { errorMessage } from '@/lib/errorMessage';
import { formatMoney, rupeesToPaise } from '@/lib/money';
import type { FeeStructure } from '@/types/fees';
import { Banner, Button, FieldLabel, Input } from '@/components/ui/Primitives';
import { cn } from '@/lib/cn';

type AmountKey =
  'tuitionFee' | 'examFee' | 'transportFee' | 'hostelFee' | 'otherFee';

const ALL: AmountKey[] = [
  'tuitionFee',
  'examFee',
  'transportFee',
  'hostelFee',
  'otherFee',
];

const LABEL: Record<AmountKey, string> = {
  tuitionFee: 'Tuition fee',
  examFee: 'Exam fee',
  transportFee: 'Transport fee',
  hostelFee: 'Hostel fee',
  otherFee: 'Other fee',
};

const EDITABLE: { key: AmountKey; label: string; placeholder: string }[] = [
  { key: 'tuitionFee', label: 'Academic fee', placeholder: 'e.g. 40000' },
  { key: 'examFee', label: 'Exam fee', placeholder: 'e.g. 2000' },
  { key: 'otherFee', label: 'Other fee', placeholder: 'e.g. 5000' },
];

const BLANK: Record<AmountKey, string> = {
  tuitionFee: '',
  examFee: '',
  transportFee: '',
  hostelFee: '',
  otherFee: '',
};

const toInput = (paise: number): string => String(paise / 100);

const fromStructure = (structure: FeeStructure): Record<AmountKey, string> => ({
  tuitionFee: toInput(structure.tuitionFee),
  examFee: toInput(structure.examFee),
  transportFee: toInput(structure.transportFee),
  hostelFee: toInput(structure.hostelFee),
  otherFee: toInput(structure.otherFee),
});

type Parsed =
  | { ok: true; paise: Record<AmountKey, number> }
  | { ok: false; problem: string };

const parse = (
  typed: Record<AmountKey, string>,
  initial: FeeStructure | null,
): Parsed => {
  const paise = {} as Record<AmountKey, number>;
  for (const key of ALL) paise[key] = initial ? initial[key] : 0;

  for (const { key, label } of EDITABLE) {
    const raw = typed[key].trim();
    if (!raw) {
      paise[key] = 0;
      continue;
    }

    const value = rupeesToPaise(raw);
    if (value === null) {
      return {
        ok: false,
        problem: `${label} must be a plain amount — up to two decimals, no ₹ or minus sign.`,
      };
    }
    paise[key] = value;
  }

  const total = ALL.reduce((sum, key) => sum + paise[key], 0);
  if (total <= 0) {
    return {
      ok: false,
      problem:
        'The total must be more than ₹0 — enter an academic fee, an exam fee or an other fee.',
    };
  }

  return { ok: true, paise };
};

export const FeeStructureForm = ({
  sectionId,
  academicYearId,
  sectionName,
  academicYearLabel,
  initial,
  onDone,
  onCancel,
}: {
  sectionId: string;
  academicYearId: string;
  sectionName: string;
  academicYearLabel: string;
  initial: FeeStructure | null;
  onDone: () => void;
  onCancel: () => void;
}) => {
  const [amounts, setAmounts] = useState<Record<AmountKey, string>>(() =>
    initial ? fromStructure(initial) : BLANK,
  );
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  const create = useCreateFeeStructure();
  const update = useUpdateFeeStructure();
  const saving = create.isPending || update.isPending;

  const liveTotal = useMemo(
    () =>
      ALL.reduce((sum, key) => {
        if (initial && !EDITABLE.some((field) => field.key === key)) {
          return sum + initial[key];
        }
        return sum + (rupeesToPaise(amounts[key]) ?? 0);
      }, 0),
    [amounts, initial],
  );

  const carried = useMemo(() => {
    if (!initial) return [];
    return ALL.filter(
      (key) => !EDITABLE.some((field) => field.key === key) && initial[key] > 0,
    ).map((key) => `${LABEL[key]} ${formatMoney(initial[key])}`);
  }, [initial]);

  const setAmount = (key: AmountKey) => (text: string) => {
    setAmounts((prev) => ({ ...prev, [key]: text }));
    if (error) setError(null);
  };

  const submit = () => {
    if (saving) return;

    const result = parse(amounts, initial);
    if (!result.ok) {
      setError(result.problem);
      return;
    }
    setError(null);

    const onError = (err: unknown) => setError(errorMessage(err));
    const onSuccess = () => {
      showToast({
        tone: 'success',
        title: initial ? 'Fee structure updated' : 'Fee structure created',
        message: `${sectionName} · ${academicYearLabel}`,
      });
      onDone();
    };

    if (initial) {
      update.mutate(
        { id: initial.id, body: result.paise },
        { onSuccess, onError },
      );
      return;
    }

    create.mutate(
      {
        sectionId,
        academicYearId,
        ...result.paise,
      },
      { onSuccess, onError },
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-label">
          {initial
            ? "Edit this year's fee structure."
            : 'This section has no fee structure for the selected year.'}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {sectionName} · {academicYearLabel}. One structure per section and
          academic year — its total becomes the invoice amount for each student.
        </p>
        {!initial ? (
          <p className="mt-1.5 text-[11px] text-subtle">
            Transport and hostel are not asked for here — they are saved as ₹0.
          </p>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {EDITABLE.map((field) => (
          <div key={field.key}>
            <FieldLabel htmlFor={`fee-${field.key}`}>
              {field.label} (₹)
            </FieldLabel>
            <Input
              id={`fee-${field.key}`}
              value={amounts[field.key]}
              onChange={(e) => setAmount(field.key)(e.target.value)}
              placeholder={field.placeholder}
              inputMode="decimal"
              autoComplete="off"
            />
          </div>
        ))}
      </div>

      <div className="rounded-xl bg-muted p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground">
              TOTAL PER STUDENT
            </p>
            <p className="mt-0.5 text-[11px] text-subtle">
              Becomes the invoice amount
            </p>
          </div>
          <p className="text-xl font-extrabold text-primary tabular-nums">
            {formatMoney(liveTotal)}
          </p>
        </div>
        {carried.length > 0 ? (
          <p className="mt-3 text-[11px] text-subtle">
            Kept from this structure: {carried.join(' · ')}
          </p>
        ) : null}
      </div>

      {error ? <Banner tone="danger" title={error} /> : null}

      <div className="flex gap-3">
        <Button
          variant="secondary"
          className="flex-1"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button
          className={cn('flex-[2]')}
          icon={initial ? Save : Plus}
          loading={saving}
          onClick={submit}
        >
          {initial ? 'Save structure' : 'Create structure'}
        </Button>
      </div>
    </div>
  );
};
