import { useState } from 'react';
import { z } from 'zod';
import { UserPlus } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useCreateTeacher } from '@/hooks/useOnboarding';
import { useGetSubjects } from '@/hooks/useSubjects';
import { errorMessage } from '@/lib/errorMessage';
import type { CreatedTeacher } from '@/types/onboarding';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
} from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/Skeleton';

const emailSchema = z.email();

export const CreateTeacherCard = () => {
  const { user } = useAuth();
  const {
    data: subjects,
    isLoading: subjectsLoading,
    isError: subjectsError,
  } = useGetSubjects();
  const { mutate: createTeacher, isPending } = useCreateTeacher();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subjectIds, setSubjectIds] = useState<string[]>([]);
  const [created, setCreated] = useState<
    (CreatedTeacher & { name: string }) | null
  >(null);
  const [feedback, setFeedback] = useState<{
    visible: boolean;
    type: 'success' | 'error';
    title: string;
    message: string;
  }>({ visible: false, type: 'success', title: '', message: '' });

  const schoolId = user?.school?.id ?? null;
  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const emailValid = emailSchema.safeParse(trimmedEmail).success;
  const valid =
    !!schoolId && trimmedName.length > 0 && emailValid && subjectIds.length > 0;

  const toggleSubject = (subjectId: string) =>
    setSubjectIds((prev) =>
      prev.includes(subjectId)
        ? prev.filter((id) => id !== subjectId)
        : [...prev, subjectId],
    );

  const submit = () => {
    if (!valid || !schoolId) return;
    setCreated(null);

    createTeacher(
      {
        name: trimmedName,
        email: trimmedEmail,
        schoolId,
        subjectIds,
      },
      {
        onSuccess: (res) => {
          setCreated({ ...res, name: trimmedName });
          setFeedback({
            visible: true,
            type: 'success',
            title: `${trimmedName} created`,
            message: res.emailSent
              ? `Login ID ${res.authId}. The details were emailed to ${res.emailedTo}. Password nnpu123 until they change it.`
              : `Login ID ${res.authId}. Sending the email failed, so pass this ID on by hand — password nnpu123.`,
          });
          setName('');
          setEmail('');
          setSubjectIds([]);
        },
        onError: (err) =>
          setFeedback({
            visible: true,
            type: 'error',
            title: 'Could not create teacher',
            message: errorMessage(err),
          }),
      },
    );
  };

  return (
    <Card className="space-y-4">
      <p className="text-sm text-label">
        Create a teacher account and record the subjects they teach. The
        subjects are saved on the teacher, not on a section — staff them into
        sections from here afterwards. The login ID and password are emailed to
        the address below.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="teacher-name">Teacher name</FieldLabel>
          <Input
            id="teacher-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ravi Kumar"
            maxLength={80}
          />
        </div>
        <div>
          <FieldLabel htmlFor="teacher-email">Email</FieldLabel>
          <Input
            id="teacher-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@college.example"
            maxLength={120}
            autoComplete="off"
            aria-invalid={trimmedEmail.length > 0 && !emailValid}
          />
          {trimmedEmail.length > 0 && !emailValid ? (
            <p className="mt-1 text-xs text-destructive">
              That doesn&apos;t look like an email address.
            </p>
          ) : null}
        </div>
      </div>

      <div>
        <FieldLabel>Subjects taught</FieldLabel>
        {subjectsLoading ? (
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-8 w-24 rounded-full" />
            ))}
          </div>
        ) : subjectsError ? (
          <p className="text-sm text-subtle">
            Couldn&apos;t load subjects. Check your connection and try again.
          </p>
        ) : !subjects || subjects.length === 0 ? (
          <p className="text-sm text-subtle">
            No subjects are defined yet, so none can be recorded.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {subjects.map((subject) => {
                const active = subjectIds.includes(subject.id);
                return (
                  <button
                    key={subject.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSubject(subject.id)}
                    className={
                      active
                        ? 'rounded-full border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-white'
                        : 'rounded-full border border-border bg-card px-3 py-1.5 text-sm font-medium text-label hover:bg-muted'
                    }
                  >
                    {subject.hasPractical
                      ? `${subject.name} · practical`
                      : subject.name}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {subjectIds.length === 0
                ? 'Pick at least one subject.'
                : `${subjectIds.length} selected`}
            </p>
          </>
        )}
      </div>

      <Button
        icon={UserPlus}
        onClick={submit}
        disabled={!valid}
        loading={isPending}
        className="w-full sm:w-auto"
      >
        Create teacher
      </Button>

      {!schoolId ? (
        <p className="text-xs text-warning">
          Your account came back without a college id, so a teacher cannot be
          created right now.
        </p>
      ) : null}

      {created ? (
        <Banner
          tone={created.emailSent ? 'success' : 'warning'}
          title={`${created.name} created`}
        >
          {created.emailSent
            ? `Login ID ${created.authId}. The details were emailed to ${created.emailedTo}. Password nnpu123 until they change it.`
            : `Login ID ${created.authId}. Nothing was delivered to ${
                created.emailedTo ?? 'them'
              }, so pass this ID on directly — password nnpu123.`}
        </Banner>
      ) : null}

      <Modal
        open={feedback.visible}
        onClose={() => setFeedback((f) => ({ ...f, visible: false }))}
        title={feedback.title}
        size="sm"
        footer={
          <div className="flex gap-2">
            {feedback.type === 'error' ? (
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  setFeedback((f) => ({ ...f, visible: false }));
                  submit();
                }}
              >
                Try again
              </Button>
            ) : null}
            <Button
              className="flex-1"
              onClick={() => setFeedback((f) => ({ ...f, visible: false }))}
            >
              {feedback.type === 'success' ? 'Done' : 'Dismiss'}
            </Button>
          </div>
        }
      >
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={
            feedback.type === 'error'
              ? 'py-2 text-center text-sm leading-relaxed text-destructive-strong'
              : 'py-2 text-center text-sm leading-relaxed text-label'
          }
        >
          {feedback.message}
        </p>
      </Modal>
    </Card>
  );
};
