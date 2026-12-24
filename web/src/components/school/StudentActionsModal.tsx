import { useState } from 'react';
import {
  ChevronRight,
  Key,
  Mail,
  Shuffle,
  UserCheck,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import {
  useActivateUser,
  useDeactivateUser,
  useResetPassword,
  useSendCredentials,
  useTransferStudent,
} from '@/hooks/useUsers';
import type { Section } from '@/types/section';
import { sectionStreamValue } from '@/lib/sectionLabels';
import { errorMessage } from '@/lib/errorMessage';
import { Banner, Button, FieldLabel } from '@/components/ui/Primitives';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { SectionChips } from './SectionChips';

type Student = { id: string; name: string | null };

type ConfirmKind = 'deactivate' | 'reset' | 'send' | 'transfer';

const ActionRow = ({
  icon: Icon,
  label,
  hint,
  danger,
  loading,
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  hint: string;
  danger?: boolean;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) => (
  <button
    type="button"
    onClick={onPress}
    disabled={disabled || loading}
    className="flex w-full items-center gap-3 border-b border-muted py-3.5 text-left last:border-b-0 disabled:opacity-40"
  >
    <span
      className="grid size-9 shrink-0 place-items-center rounded-full"
      style={{ backgroundColor: danger ? '#FEF2F2' : '#F3F4F6' }}
    >
      <Icon
        className="size-4"
        style={{ color: danger ? '#DC2626' : '#374151' }}
        aria-hidden="true"
      />
    </span>
    <span className="min-w-0 flex-1">
      <span
        className="block text-[15px] font-medium"
        style={{ color: danger ? '#DC2626' : '#111827' }}
      >
        {loading ? 'Working…' : label}
      </span>
      <span className="mt-0.5 block text-xs text-muted-foreground">
        {hint}
      </span>
    </span>
    <ChevronRight className="size-[18px] shrink-0 text-subtle" aria-hidden="true" />
  </button>
);

export const StudentActionsModal = ({
  student,
  currentSection,
  sections,
  isActive,
  onStatusChange,
  onClose,
  onNotice,
}: {
  student: Student;
  currentSection: Section;
  sections: Section[];
  isActive: boolean | undefined;
  onStatusChange: (userId: string, isActive: boolean) => void;
  onClose: () => void;
  onNotice: (title: string, message: string) => void;
}) => {
  const displayName = student.name ?? student.id;
  const isActiveStudent = isActive ?? true;
  const [mode, setMode] = useState<'menu' | 'transfer'>('menu');
  const [targetId, setTargetId] = useState('');
  const [confirmKind, setConfirmKind] = useState<ConfirmKind | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger';
    title: string;
    message: string;
  } | null>(null);

  const deactivate = useDeactivateUser();
  const activate = useActivateUser();
  const reset = useResetPassword();
  const sendCredentials = useSendCredentials();
  const transfer = useTransferStudent();

  const currentStream = sectionStreamValue(currentSection.session);
  const destinations = sections.filter((s) => {
    if (s.id === currentSection.id) return false;
    if (s.academicYearId !== currentSection.academicYearId) return false;
    if (s.className !== currentSection.className) return false;
    return currentStream
      ? sectionStreamValue(s.session) === currentStream
      : true;
  });
  const target = destinations.find((s) => s.id === targetId) ?? null;

  const busy =
    deactivate.isPending ||
    activate.isPending ||
    reset.isPending ||
    sendCredentials.isPending ||
    transfer.isPending;

  const runActivate = () =>
    activate.mutate(student.id, {
      onSuccess: (res) => {
        onStatusChange(res.userId, res.isActive);
        setFeedback({
          tone: 'success',
          title: res.unchanged ? 'Nothing changed' : 'Reactivated',
          message: res.unchanged
            ? `${displayName} was already active.`
            : `${displayName} can log in again.`,
        });
      },
      onError: (err) =>
        setFeedback({
          tone: 'danger',
          title: 'Could not reactivate',
          message: errorMessage(err),
        }),
    });

  const onConfirm = () => {
    if (!confirmKind) return;
    const kind = confirmKind;

    if (kind === 'deactivate') {
      deactivate.mutate(student.id, {
        onSuccess: (res) => {
          onStatusChange(res.userId, res.isActive);
          setConfirmKind(null);
          setFeedback({
            tone: 'success',
            title: res.unchanged ? 'Nothing changed' : 'Deactivated',
            message: res.unchanged
              ? `${displayName} was already deactivated.`
              : `${displayName} has been signed out and deactivated.`,
          });
        },
        onError: (err) => {
          setConfirmKind(null);
          setFeedback({
            tone: 'danger',
            title: 'Could not deactivate',
            message: errorMessage(err),
          });
        },
      });
      return;
    }

    if (kind === 'reset') {
      reset.mutate(student.id, {
        onSuccess: (res) => {
          setConfirmKind(null);
          setFeedback({
            tone: 'success',
            title: res.emailedTo
              ? 'Password reset'
              : 'Reset, but no email sent',
            message: res.emailedTo
              ? `Temporary credentials were emailed to ${res.emailedTo}.`
              : `${displayName} (${res.authId}) has no email address on file, so nothing was sent. They will need the new password from you in person.`,
          });
        },
        onError: (err) => {
          setConfirmKind(null);
          setFeedback({
            tone: 'danger',
            title: 'Could not reset password',
            message: errorMessage(err),
          });
        },
      });
      return;
    }

    if (kind === 'send') {
      sendCredentials.mutate(student.id, {
        onSuccess: (res) => {
          setConfirmKind(null);
          setFeedback({
            tone: 'success',
            title: 'Login details sent',
            message: `Emailed to ${res.emailedTo}.`,
          });
        },
        onError: (err) => {
          setConfirmKind(null);
          setFeedback({
            tone: 'danger',
            title: 'Could not send login details',
            message: errorMessage(err),
          });
        },
      });
      return;
    }

    if (!target) return;
    transfer.mutate(
      { studentId: student.id, body: { sectionId: target.id } },
      {
        onSuccess: () => {
          setConfirmKind(null);
          onClose();
          onNotice('Student moved', `${displayName} is now in ${target.name}.`);
        },
        onError: (err) => {
          setConfirmKind(null);
          setFeedback({
            tone: 'danger',
            title: 'Could not move student',
            message: errorMessage(err),
          });
        },
      },
    );
  };

  const confirmTitle =
    confirmKind === 'deactivate'
      ? `Deactivate ${displayName}?`
      : confirmKind === 'reset'
        ? `Reset ${displayName}'s password?`
        : confirmKind === 'send'
          ? `Email ${displayName}'s login details?`
          : `Move ${displayName}?`;

  const confirmMessage =
    confirmKind === 'deactivate'
      ? 'They are signed out immediately and cannot log in until reactivated.'
      : confirmKind === 'reset'
        ? 'A temporary password is issued and emailed to them. Their current password stops working.'
        : confirmKind === 'send'
          ? 'Sends their auth ID and the default password. Their password and current sessions are left alone.'
          : target
            ? `${currentSection.name} (${currentSection.academicYearLabel}) → ${target.name} (${target.academicYearLabel})`
            : undefined;

  const confirmLabel =
    confirmKind === 'deactivate'
      ? 'Deactivate'
      : confirmKind === 'reset'
        ? 'Reset'
        : confirmKind === 'send'
          ? 'Send'
          : 'Move';

  if (mode === 'transfer') {
    return (
      <>
        <Modal
          open
          onClose={onClose}
          title="Move to another section"
          subtitle={`${displayName} · currently ${currentSection.name}`}
          size="md"
          footer={
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setMode('menu')}
              >
                Back
              </Button>
              <Button
                className="flex-1"
                icon={Shuffle}
                disabled={!target}
                loading={transfer.isPending}
                onClick={() => setConfirmKind('transfer')}
              >
                {target ? `Move to ${target.name}` : 'Pick a section'}
              </Button>
            </div>
          }
        >
          <div className="space-y-3">
            {feedback ? (
              <Banner tone={feedback.tone} title={feedback.title}>
                {feedback.message}
              </Banner>
            ) : null}
            {destinations.length === 0 ? (
              <p className="text-sm text-subtle">
                There is no other section in the same stream and academic year
                to move to.
              </p>
            ) : (
              <>
                <FieldLabel>Destination</FieldLabel>
                <p className="text-xs text-subtle">
                  {currentStream
                    ? `Only ${currentStream} sections in ${currentSection.className} ${currentSection.academicYearLabel} can receive this student.`
                    : `Only sections in ${currentSection.className} ${currentSection.academicYearLabel} can receive this student.`}
                </p>
                <SectionChips
                  sections={destinations}
                  selectedIds={targetId ? [targetId] : []}
                  onToggle={setTargetId}
                />
              </>
            )}
          </div>
        </Modal>

        <ConfirmDialog
          open={confirmKind === 'transfer'}
          title={confirmTitle}
          message={confirmMessage}
          confirmLabel={confirmLabel}
          loading={transfer.isPending}
          onConfirm={onConfirm}
          onClose={() => !busy && setConfirmKind(null)}
        />
      </>
    );
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={displayName}
        subtitle={`${currentSection.name} · ${currentSection.academicYearLabel}${
          isActiveStudent ? ' · Active' : ' · Deactivated'
        }`}
        size="md"
      >
        <div>
          {feedback ? (
            <Banner tone={feedback.tone} title={feedback.title} className="mb-3">
              {feedback.message}
            </Banner>
          ) : null}

          <ActionRow
            icon={Shuffle}
            label="Move to another section"
            hint={
              isActiveStudent === false
                ? 'Reactivate the student before moving them.'
                : 'Move within the same stream and academic year.'
            }
            disabled={isActiveStudent === false}
            onPress={() => setMode('transfer')}
          />
          <ActionRow
            icon={Mail}
            label="Send login details"
            hint="Emails their auth ID. Password unchanged."
            loading={sendCredentials.isPending}
            onPress={() => setConfirmKind('send')}
          />
          <ActionRow
            icon={Key}
            label="Reset password"
            hint="Issue a temporary password by email."
            loading={reset.isPending}
            onPress={() => setConfirmKind('reset')}
          />
          {isActiveStudent !== false ? (
            <ActionRow
              icon={UserX}
              label="Deactivate account"
              hint="Blocks login and ends their sessions."
              danger
              loading={deactivate.isPending}
              onPress={() => setConfirmKind('deactivate')}
            />
          ) : null}
          {isActiveStudent !== true ? (
            <ActionRow
              icon={UserCheck}
              label="Reactivate account"
              hint="Lets them log in again."
              loading={activate.isPending}
              onPress={runActivate}
            />
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmKind && confirmKind !== 'transfer'}
        title={confirmTitle}
        message={confirmMessage}
        confirmLabel={confirmLabel}
        danger={confirmKind === 'deactivate' || confirmKind === 'reset'}
        loading={busy}
        onConfirm={onConfirm}
        onClose={() => !busy && setConfirmKind(null)}
      />
    </>
  );
};
