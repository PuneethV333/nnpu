import { useMemo, useRef, useState } from 'react';
import { Upload, UserPlus } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useGetAllSections } from '@/hooks/useSections';
import { useGetCombinations } from '@/hooks/useCombinations';
import { useCreateStudent } from '@/hooks/useOnboarding';
import { useImportStudents } from '@/hooks/useEnrollment';
import { errorMessage } from '@/lib/errorMessage';
import {
  sectionSessionLabel,
  sectionStreamValue,
} from '@/lib/sectionLabels';
import type { ImportStudentsResponse } from '@/types/enrollment';
import {
  Banner,
  Button,
  Card,
  ChoiceChips,
  FieldLabel,
  Input,
  PillTabs,
} from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/Skeleton';
import { SectionChips } from './SectionChips';

const LANGUAGES = ['Kannada', 'Hindi', 'Sanskrit'] as const;
type Language = (typeof LANGUAGES)[number];

const ResultModal = ({
  open,
  type,
  title,
  message,
  onClose,
  onRetry,
}: {
  open: boolean;
  type: 'success' | 'error';
  title: string;
  message: string;
  onClose: () => void;
  onRetry?: () => void;
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    size="sm"
    footer={
      <div className="flex gap-2">
        {type === 'error' && onRetry ? (
          <Button variant="secondary" className="flex-1" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
        <Button className="flex-1" onClick={onClose}>
          {type === 'success' ? 'Done' : 'Dismiss'}
        </Button>
      </div>
    }
  >
    <p
      role={type === 'error' ? 'alert' : 'status'}
      className={
        type === 'success'
          ? 'py-2 text-center text-sm leading-relaxed text-label'
          : 'py-2 text-center text-sm leading-relaxed text-destructive-strong'
      }
    >
      {message}
    </p>
  </Modal>
);

const SingleStudentCard = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: sections } = useGetAllSections();
  const {
    data: combinations,
    isLoading: combinationsLoading,
    isError: combinationsError,
  } = useGetCombinations();
  const { mutate: createStudent, isPending } = useCreateStudent();

  const [sectionId, setSectionId] = useState('');
  const [name, setName] = useState('');
  const [combinationId, setCombinationId] = useState('');
  const [language, setLanguage] = useState<Language>('Kannada');
  const [created, setCreated] = useState<{
    name: string;
    authId: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    visible: boolean;
    type: 'success' | 'error';
    title: string;
    message: string;
  }>({ visible: false, type: 'success', title: '', message: '' });

  const section = useMemo(
    () => (sections ?? []).find((s) => s.id === sectionId) ?? null,
    [sections, sectionId],
  );

  const stream = section ? sectionStreamValue(section.session) : null;
  const classYear =
    section && (section.className === '1' || section.className === '2')
      ? section.className
      : null;

  const streamCombinations = useMemo(
    () => (combinations ?? []).filter((c) => c.stream === stream),
    [combinations, stream],
  );

  const selectedCombination =
    streamCombinations.find((c) => c.id === combinationId) ?? null;

  const schoolId = user?.school?.id ?? null;
  const trimmedName = name.trim();
  const valid =
    !!section &&
    !!classYear &&
    !!stream &&
    !!schoolId &&
    !!combinationId &&
    trimmedName.length > 0;

  const submit = () => {
    if (
      !valid ||
      !section ||
      !stream ||
      !classYear ||
      !schoolId ||
      !selectedCombination
    ) {
      return;
    }

    createStudent(
      {
        name: trimmedName,
        schoolId,
        classYear,
        stream,
        session: sectionSessionLabel(section.session),
        subjectCode: selectedCombination.idCode,
        language,
      },
      {
        onSuccess: (res) => {
          setCreated({ name: trimmedName, authId: res.authId });
          setFeedback({
            visible: true,
            type: 'success',
            title: `${trimmedName} created`,
            message: `Login ID ${res.authId}. No email was sent — give this ID to the student, password nnpu123.`,
          });
          setName('');
          setCombinationId('');
          void queryClient.invalidateQueries({
            queryKey: ['students', section.id],
          });
        },
        onError: (err) =>
          setFeedback({
            visible: true,
            type: 'error',
            title: 'Could not create student',
            message: errorMessage(err),
          }),
      },
    );
  };

  return (
    <Card className="space-y-4">
      <p className="text-sm text-label">
        Create a single account by hand. The student gets the password nnpu123,
        but no email is sent — share the login ID that appears here once it is
        saved.
      </p>

      <div>
        <FieldLabel>Section</FieldLabel>
        {!sections || sections.length === 0 ? (
          <p className="text-sm text-subtle">
            No sections yet — create one before adding students.
          </p>
        ) : (
          <SectionChips
            sections={sections}
            selectedIds={sectionId ? [sectionId] : []}
            onToggle={(id) => {
              setSectionId(id === sectionId ? '' : id);
              setCombinationId('');
            }}
          />
        )}
      </div>

      <div>
        <FieldLabel htmlFor="single-student-name">Student name</FieldLabel>
        <Input
          id="single-student-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Ananya Rao"
          maxLength={80}
        />
      </div>

      {section ? (
        <div>
          <FieldLabel>Combination</FieldLabel>
          {!stream ? (
            <p className="text-sm text-subtle">
              {section.name} has no stream prefix, so a combination cannot be
              resolved for it.
            </p>
          ) : combinationsLoading ? (
            <div className="flex gap-2">
              <Skeleton className="h-8 w-20 rounded-full" />
              <Skeleton className="h-8 w-20 rounded-full" />
            </div>
          ) : combinationsError ? (
            <p className="text-sm text-subtle">
              Couldn&apos;t load combinations. Check your connection and try
              again.
            </p>
          ) : streamCombinations.length === 0 ? (
            <p className="text-sm text-subtle">
              No {stream} combinations are defined yet.
            </p>
          ) : (
            <>
              <ChoiceChips
                options={streamCombinations.map((c) => ({
                  value: c.id,
                  label: c.code,
                }))}
                value={combinationId}
                onChange={setCombinationId}
              />
              {selectedCombination ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  {selectedCombination.name}
                </p>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      <div>
        <FieldLabel>Second language</FieldLabel>
        <ChoiceChips
          options={LANGUAGES.map((l) => ({ value: l, label: l }))}
          value={language}
          onChange={(next) => setLanguage(next)}
        />
      </div>

      <Button
        icon={UserPlus}
        onClick={submit}
        disabled={!valid}
        loading={isPending}
        className="w-full sm:w-auto"
      >
        {section ? 'Create student' : 'Pick a section first'}
      </Button>

      {!schoolId ? (
        <p className="text-xs text-warning">
          Your account came back without a college id, so a student cannot be
          created right now.
        </p>
      ) : null}

      {created ? (
        <Banner tone="success" title={`${created.name} created`}>
          {`Login ID ${created.authId}. Password nnpu123 — no email was sent, so pass this ID on directly.`}
        </Banner>
      ) : null}

      <ResultModal
        open={feedback.visible}
        type={feedback.type}
        title={feedback.title}
        message={feedback.message}
        onClose={() => setFeedback((f) => ({ ...f, visible: false }))}
        onRetry={
          feedback.type === 'error'
            ? () => {
                setFeedback((f) => ({ ...f, visible: false }));
                submit();
              }
            : undefined
        }
      />
    </Card>
  );
};

const ImportCard = () => {
  const { data: sections, isLoading } = useGetAllSections();
  const { mutate: importStudents, isPending } = useImportStudents();
  const [pickedId, setPickedId] = useState('');
  const [result, setResult] = useState<ImportStudentsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const picked = useMemo(
    () => (sections ?? []).find((s) => s.id === pickedId) ?? null,
    [sections, pickedId],
  );

  const handleFile = (file: File | undefined) => {
    if (!file || !picked) return;
    setResult(null);
    setError(null);
    importStudents(
      {
        sectionId: picked.id,
        year: picked.academicYearStart,
        file,
      },
      {
        onSuccess: (res) => {
          setResult(res);
          setPickedId('');
        },
        onError: (err) => setError(errorMessage(err, 'Import failed')),
      },
    );
  };

  return (
    <Card className="space-y-4">
      <p className="text-sm text-label">
        Students are added by uploading a CSV into one session. Create the
        session first, then pick it below.
      </p>

      <div className="rounded-xl border border-dashed border-border p-4">
        <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground">
          CSV COLUMNS
        </p>
        <p className="text-xs text-label">
          name,email,stream,combination,language
        </p>
        <p className="mt-2 text-xs leading-5 text-subtle">
          Every new student gets the password nnpu123 and an email with their
          login ID, asking them to change it.
        </p>
      </div>

      {!isLoading && sections && sections.length > 0 ? (
        <div>
          <FieldLabel>Session</FieldLabel>
          <SectionChips
            sections={sections}
            selectedIds={pickedId ? [pickedId] : []}
            onToggle={(id) => {
              setPickedId(id);
              setResult(null);
              setError(null);
            }}
          />
        </div>
      ) : null}

      {picked ? (
        <p className="text-xs text-muted-foreground">
          Uploading into{' '}
          <span className="font-semibold text-primary">{picked.name}</span> (
          {picked.academicYearLabel}).
        </p>
      ) : null}

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <Button
        icon={Upload}
        onClick={() => fileInputRef.current?.click()}
        disabled={!picked}
        loading={isPending}
        className="w-full sm:w-auto"
      >
        {picked ? 'Choose CSV and upload' : 'Pick a session first'}
      </Button>

      {error ? <Banner tone="danger" title="Import failed">{error}</Banner> : null}

      {result ? (
        <div className="space-y-2.5">
          <Banner
            tone="success"
            title={`${result.created.length} student(s) created`}
          >
            {result.emailsQueued !== undefined
              ? result.emailsQueued > 0
                ? `${result.emailsQueued} login email(s) queued — delivering in the background.`
                : 'No login emails were queued.'
              : `${result.emailed} login email(s) sent.`}
          </Banner>

          {result.emailFailed > 0 ? (
            <Banner
              tone="warning"
              title={`${result.emailFailed} email(s) failed`}
            >
              Those accounts exist but the student has not been told their
              login ID — send it to them manually.
            </Banner>
          ) : null}

          {result.skipped.length > 0 ? (
            <div className="overflow-hidden rounded-xl border border-border">
              <p className="px-3 pt-3 pb-1 text-xs font-semibold text-muted-foreground">
                {result.skipped.length} ROW(S) SKIPPED
              </p>
              {result.skipped.map((s) => (
                <div
                  key={`${s.line}-${s.name}`}
                  className="border-t border-muted px-3 py-2"
                >
                  <p className="text-sm font-medium text-primary">
                    Line {s.line} · {s.name || 'unnamed'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {s.reason}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          {result.created.length > 0 ? (
            <div className="overflow-hidden rounded-xl border border-border">
              <p className="px-3 pt-3 pb-1 text-xs font-semibold text-muted-foreground">
                NEW LOGIN IDS
              </p>
              {result.created.map((c) => (
                <div
                  key={c.authId}
                  className="flex items-center justify-between gap-2 border-t border-muted px-3 py-2"
                >
                  <p className="min-w-0 flex-1 truncate text-sm text-primary">
                    {c.name}
                  </p>
                  <p className="shrink-0 text-xs font-semibold text-muted-foreground">
                    {c.authId}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
};

export const AddStudentsCard = () => {
  const [mode, setMode] = useState<'one' | 'bulk'>('one');

  return (
    <div className="space-y-3">
      <PillTabs
        options={[
          { value: 'one', label: 'One student' },
          { value: 'bulk', label: 'Bulk (CSV)' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'one' ? <SingleStudentCard /> : <ImportCard />}
    </div>
  );
};
