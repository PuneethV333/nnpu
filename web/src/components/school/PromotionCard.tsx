import { useState } from 'react';
import { ArrowUpCircle, Eye } from 'lucide-react';
import { useGetAllSections } from '@/hooks/useSections';
import { usePromoteTo2ndPuc } from '@/hooks/useEnrollment';
import type { PromoteTo2ndPucResponse } from '@/types/enrollment';
import { errorMessage } from '@/lib/errorMessage';
import {
  Banner,
  Button,
  Card,
  Pill,
} from '@/components/ui/Primitives';
import { ConfirmDialog } from '@/components/ui/Modal';
import { SectionPickerGroups } from './SectionPickerGroups';

const PromotionResult = ({ result }: { result: PromoteTo2ndPucResponse }) => {
  const toMove = result.sections.reduce((n, s) => n + s.studentsToMove, 0);
  const skipped = result.sections.reduce((n, s) => n + s.skipped.length, 0);

  return (
    <div className="mt-4 space-y-2.5">
      <Banner
        tone={result.dryRun ? 'info' : 'success'}
        title={
          result.dryRun
            ? `Preview: ${toMove} student(s) would move`
            : `${result.moved} student(s) promoted`
        }
      >
        {`Into ${result.targetAcademicYearLabel}.${
          result.dryRun ? ' Nothing has been changed yet.' : ''
        }`}
      </Banner>

      {skipped > 0 ? (
        <Banner tone="warning" title={`${skipped} student(s) left behind`}>
          They need a decision from you — see the reasons below.
        </Banner>
      ) : null}

      {result.sections.map((s) => (
        <div key={s.sourceSectionId} className="rounded-xl border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 flex-1 text-sm font-semibold text-primary">
              {s.sourceName} → {s.targetName}
            </p>
            <p className="text-sm font-bold text-primary tabular-nums">
              {s.studentsToMove}
            </p>
          </div>
          {s.targetCreated ? (
            <div className="mt-1.5">
              <Pill
                label={
                  result.dryRun ? 'Section will be created' : 'Section created'
                }
                color="#2563EB"
              />
            </div>
          ) : null}
          {s.skipped.map((k, i) => (
            <div
              key={`${k.name}-${i}`}
              className="mt-2 border-t border-muted pt-2"
            >
              <p className="text-xs font-medium text-warning">{k.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{k.reason}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

export const PromotionCard = () => {
  const { data: sections } = useGetAllSections();
  const { mutate: promote, isPending, variables } = usePromoteTo2ndPuc();

  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<PromoteTo2ndPucResponse | null>(null);
  const [done, setDone] = useState<PromoteTo2ndPucResponse | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const body = { sections: selected.map((sectionId) => ({ sectionId })) };
  const previewing = isPending && variables?.dryRun === true;
  const promoting = isPending && variables?.dryRun !== true;

  const change = (next: string[]) => {
    setSelected(next);
    setPreview(null);
    setDone(null);
    setError(null);
  };

  const runPreview = () => {
    setDone(null);
    setError(null);
    promote(
      { ...body, dryRun: true },
      {
        onSuccess: setPreview,
        onError: (err) => setError(errorMessage(err, 'Preview failed')),
      },
    );
  };

  const confirm = () => {
    if (!preview) return;
    promote(body, {
      onSuccess: (res) => {
        setDone(res);
        setPreview(null);
        setSelected([]);
        setConfirming(false);
      },
      onError: (err) => {
        setConfirming(false);
        setError(errorMessage(err, 'Promotion failed'));
      },
    });
  };

  const toMove =
    preview?.sections.reduce((n, s) => n + s.studentsToMove, 0) ?? 0;

  return (
    <Card>
      <p className="text-sm text-label">
        Moves every active student in the chosen 1st-PUC sections into the
        matching 2nd-PUC section of the next academic year. Preview first.
      </p>

      <div className="mt-4">
        {!sections || sections.length === 0 ? (
          <p className="text-sm text-subtle">No sections available.</p>
        ) : (
          <SectionPickerGroups
            sections={sections}
            selectedIds={selected}
            onChange={change}
          />
        )}
      </div>

      {error ? (
        <Banner tone="danger" title={error} className="mt-4" />
      ) : null}

      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
        <Button
          variant={preview ? 'secondary' : 'primary'}
          icon={Eye}
          onClick={runPreview}
          disabled={selected.length === 0 || promoting}
          loading={previewing}
          className="sm:flex-1"
        >
          {selected.length
            ? `Preview (${selected.length} section${selected.length > 1 ? 's' : ''})`
            : 'Select sections'}
        </Button>
        {preview ? (
          <Button
            icon={ArrowUpCircle}
            onClick={() => setConfirming(true)}
            loading={promoting}
            className="sm:flex-1"
          >
            Confirm promotion
          </Button>
        ) : null}
      </div>

      {preview ? <PromotionResult result={preview} /> : null}
      {done ? <PromotionResult result={done} /> : null}

      <ConfirmDialog
        open={confirming}
        title="Promote to 2nd PUC?"
        message={
          preview
            ? `${toMove} student(s) from ${selected.length} section(s) move into ${preview.targetAcademicYearLabel}. Missing 2nd-PUC sections are created. This cannot be undone from the app.`
            : undefined
        }
        confirmLabel="Promote"
        danger
        loading={promoting}
        onConfirm={confirm}
        onClose={() => !promoting && setConfirming(false)}
      />
    </Card>
  );
};
