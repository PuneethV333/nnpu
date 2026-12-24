import { useState } from 'react';
import { FileText, Pencil } from 'lucide-react';
import { useGenerateInvoices, useGetFeeStructure } from '@/hooks/useFees';
import { formatMoney } from '@/lib/money';
import { errorMessage } from '@/lib/errorMessage';
import { Banner, Button, FieldLabel, Input } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { FeeStructureForm } from './FeeStructureForm';
import { cn } from '@/lib/cn';

const today = () => new Date().toISOString().slice(0, 10);
const in30Days = () => {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString().slice(0, 10);
};

export const GenerateInvoicesModal = ({
  sectionId,
  sectionName,
  academicYearId,
  academicYearLabel,
  studentCount,
  onClose,
}: {
  sectionId: string;
  sectionName: string;
  academicYearId: string;
  academicYearLabel: string;
  studentCount: number;
  onClose: () => void;
}) => {
  const { data: structure, isLoading: loadingStructure } = useGetFeeStructure(
    sectionId,
    academicYearId,
  );
  const { mutate: generate, isPending: generating } = useGenerateInvoices();

  const [dueDate, setDueDate] = useState(in30Days());
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<{
    title: string;
    message: string;
  } | null>(null);

  const dateInvalid = !/^\d{4}-\d{2}-\d{2}$/.test(dueDate);

  const total = structure
    ? structure.tuitionFee +
      structure.examFee +
      structure.transportFee +
      structure.hostelFee +
      structure.otherFee
    : 0;

  const noStructure = !loadingStructure && !structure;

  const submit = () => {
    if (!structure || dateInvalid || generating) return;
    setError(null);

    generate(
      {
        feeStructureId: structure.id,
        dueDate,
        ...(description.trim() ? { description: description.trim() } : {}),
      },
      {
        onSuccess: (res) => {
          const suffix =
            res.created === 0
              ? ` Every student in this section already has an invoice for this fee structure (${res.skipped} skipped).`
              : ` ${res.skipped > 0 ? `${res.skipped} already had one. ` : ''}`;
          setResult({
            title: res.created > 0 ? 'Invoices generated' : 'Nothing to generate',
            message: `${res.created} invoice${res.created === 1 ? '' : 's'} created.${suffix}`,
          });
        },
        onError: (err) => setError(errorMessage(err, "Couldn't generate invoices.")),
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? 'Fee structure' : 'Generate invoices'}
      subtitle={`${sectionName} · ${academicYearLabel} · ${studentCount} student${
        studentCount === 1 ? '' : 's'
      }`}
      size="lg"
    >
      {loadingStructure ? (
        <p className="py-8 text-center text-sm text-subtle">
          Loading fee structure…
        </p>
      ) : noStructure || editing ? (
        <FeeStructureForm
          sectionId={sectionId}
          academicYearId={academicYearId}
          sectionName={sectionName}
          academicYearLabel={academicYearLabel}
          initial={structure ?? null}
          onDone={() => setEditing(false)}
          onCancel={structure ? () => setEditing(false) : onClose}
        />
      ) : result ? (
        <div className="space-y-4">
          <Banner tone="success" title={result.title}>
            {result.message}
          </Banner>
          <Button className="w-full" onClick={onClose}>
            Done
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-muted p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground">
                PER STUDENT
              </p>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
              >
                <Pencil className="size-3" aria-hidden="true" />
                Edit
              </button>
            </div>
            <p className="mt-1 text-2xl font-extrabold text-primary tabular-nums">
              {formatMoney(total)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              One invoice each for {studentCount} student
              {studentCount === 1 ? '' : 's'}
            </p>
          </div>

          <div>
            <FieldLabel htmlFor="generate-due-date">Due date</FieldLabel>
            <Input
              id="generate-due-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
            {dateInvalid ? (
              <p className="mt-1 text-xs text-destructive">Pick a due date.</p>
            ) : null}
          </div>

          <div>
            <FieldLabel htmlFor="generate-description">
              Description (optional, e.g. Term 1 — {today()})
            </FieldLabel>
            <Input
              id="generate-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Term 1 fees"
            />
          </div>

          {error ? <Banner tone="danger" title={error} /> : null}

          <div className="flex gap-3">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={onClose}
              disabled={generating}
            >
              Cancel
            </Button>
            <Button
              className={cn('flex-[2]')}
              icon={FileText}
              loading={generating}
              disabled={dateInvalid || studentCount === 0}
              onClick={submit}
            >
              Generate {studentCount}
            </Button>
          </div>

          <p className="text-center text-[11px] text-subtle">
            Students already invoiced for this structure are skipped, so running
            it twice will not double-bill.
          </p>
        </div>
      )}
    </Modal>
  );
};
