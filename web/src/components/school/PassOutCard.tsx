import { useState } from 'react';
import { Eye, UserX } from 'lucide-react';
import { useGetAllSections } from '@/hooks/useSections';
import { usePassOutStudents } from '@/hooks/useUsers';
import type { PassOutResponse } from '@/types/users';
import { errorMessage } from '@/lib/errorMessage';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
} from '@/components/ui/Primitives';
import { ConfirmDialog } from '@/components/ui/Modal';
import { SectionPickerGroups } from './SectionPickerGroups';

const CONFIRM_WORD = 'PASS OUT';

const PassOutResult = ({ result }: { result: PassOutResponse }) => (
  <div className="mt-4 space-y-2.5">
    <Banner
      tone={result.dryRun ? 'info' : 'success'}
      title={
        result.dryRun
          ? `Preview: ${result.deactivated} account(s) would be deactivated`
          : `${result.deactivated} account(s) deactivated`
      }
    >
      {result.dryRun
        ? 'Nothing has been changed yet.'
        : 'Their sessions were revoked and they can no longer log in.'}
    </Banner>

    {result.classTeachersUntouched.length > 0 ? (
      <Banner tone="warning" title="Class teachers left active">
        <p className="mt-0.5 text-xs leading-5 text-[#92400E]">
          Staff attached to these sections are never deactivated, so the count
          above can be lower than expected:
        </p>
        {result.classTeachersUntouched.map((t) => (
          <p
            key={t.name}
            className="mt-0.5 text-xs font-semibold text-[#92400E]"
          >
            • {t.name} — {t.reason}
          </p>
        ))}
      </Banner>
    ) : null}

    {result.sections.map((s) => (
      <div
        key={s.sectionId}
        className="flex items-center justify-between gap-2 rounded-xl border border-border p-3"
      >
        <p className="min-w-0 flex-1 text-sm font-semibold text-primary">
          {s.sectionName}
        </p>
        <p className="text-sm font-bold text-primary tabular-nums">
          {s.passedOut}
        </p>
      </div>
    ))}
  </div>
);

export const PassOutCard = () => {
  const { data: sections } = useGetAllSections();
  const { mutate: passOut, isPending, variables } = usePassOutStudents();

  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [preview, setPreview] = useState<PassOutResponse | null>(null);
  const [done, setDone] = useState<PassOutResponse | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewing = isPending && variables?.dryRun === true;
  const running = isPending && variables?.dryRun !== true;

  const body = {
    sections: selected.map((sectionId) => ({ sectionId })),
    ...(reason.trim() ? { reason: reason.trim() } : {}),
  };

  const change = (next: string[]) => {
    setSelected(next);
    setPreview(null);
    setDone(null);
    setTyped('');
    setError(null);
  };

  const runPreview = () => {
    setDone(null);
    setError(null);
    passOut(
      { ...body, dryRun: true },
      {
        onSuccess: setPreview,
        onError: (err) => setError(errorMessage(err, 'Preview failed')),
      },
    );
  };

  const confirm = () => {
    if (!preview) return;
    passOut(body, {
      onSuccess: (res) => {
        setDone(res);
        setPreview(null);
        setSelected([]);
        setTyped('');
        setReason('');
        setConfirming(false);
      },
      onError: (err) => {
        setConfirming(false);
        setError(errorMessage(err, 'Pass-out failed'));
      },
    });
  };

  const typedOk = typed.trim().toUpperCase() === CONFIRM_WORD;

  return (
    <Card>
      <p className="text-sm text-label">
        Deactivates every active student in the chosen sections once the year
        closes. Teachers are never touched.
      </p>

      <div className="mt-4">
        {!sections || sections.length === 0 ? (
          <p className="text-sm text-subtle">No sections available.</p>
        ) : (
          <SectionPickerGroups
            sections={sections}
            selectedIds={selected}
            onChange={change}
            activeColor="#DC2626"
          />
        )}
      </div>

      <div className="mt-4">
        <FieldLabel htmlFor="passout-reason">Reason (optional)</FieldLabel>
        <Input
          id="passout-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. 2026 graduating batch"
          maxLength={200}
        />
      </div>

      {error ? (
        <Banner tone="danger" title={error} className="mt-4" />
      ) : null}

      <div className="mt-4">
        <Button
          variant={preview ? 'secondary' : 'primary'}
          icon={Eye}
          onClick={runPreview}
          disabled={selected.length === 0 || running}
          loading={previewing}
          className="w-full"
        >
          {selected.length
            ? `Preview (${selected.length} section${selected.length > 1 ? 's' : ''})`
            : 'Select sections'}
        </Button>
      </div>

      {preview ? (
        <>
          <PassOutResult result={preview} />
          <div className="mt-4 space-y-2">
            <div>
              <FieldLabel htmlFor="passout-confirm">
                Type {CONFIRM_WORD} to confirm
              </FieldLabel>
              <Input
                id="passout-confirm"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoCapitalize="characters"
                autoCorrect="off"
                placeholder={CONFIRM_WORD}
              />
            </div>
            <Button
              variant="danger"
              icon={UserX}
              onClick={() => setConfirming(true)}
              disabled={!typedOk || preview.deactivated === 0}
              loading={running}
              className="w-full"
            >
              Confirm pass-out
            </Button>
          </div>
        </>
      ) : null}

      {done ? <PassOutResult result={done} /> : null}

      <ConfirmDialog
        open={confirming}
        title="Pass out these students?"
        message={
          preview
            ? `${preview.deactivated} student account(s) will be deactivated and signed out. Reactivating them is a manual, one-by-one job.`
            : undefined
        }
        confirmLabel="Pass out"
        danger
        loading={running}
        onConfirm={confirm}
        onClose={() => !running && setConfirming(false)}
      />
    </Card>
  );
};
