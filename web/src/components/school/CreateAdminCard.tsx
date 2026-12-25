import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useCreateAdmin } from '@/hooks/useOnboarding';
import { errorMessage } from '@/lib/errorMessage';
import type { CreatedUser } from '@/types/onboarding';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
} from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

const DEFAULT_PASSWORD = 'nnpu123';

/**
 * Create an admin account.
 *
 * `POST /onboarding/create-admin` is admin-guarded, so only an existing admin
 * can create another one. Unlike `createTeacher`, an admin carries no email and
 * no subject list — the login ID below has to be handed over directly, with the
 * shared default password until the new admin changes it.
 */
export const CreateAdminCard = () => {
  const { user } = useAuth();
  const { mutate: createAdmin, isPending } = useCreateAdmin();

  const [name, setName] = useState('');
  const [created, setCreated] = useState<
    (CreatedUser & { name: string }) | null
  >(null);
  const [feedback, setFeedback] = useState<{
    visible: boolean;
    type: 'success' | 'error';
    title: string;
    message: string;
  }>({ visible: false, type: 'success', title: '', message: '' });

  const schoolId = user?.school?.id ?? null;
  const trimmedName = name.trim();
  const valid = !!schoolId && trimmedName.length > 0;

  const submit = () => {
    if (!valid || !schoolId) return;

    // Cleared up front so the previous result cannot be mistaken for this one.
    setCreated(null);

    createAdmin(
      {
        name: trimmedName,
        schoolId,
      },
      {
        onSuccess: (res) => {
          setCreated({ ...res, name: trimmedName });
          setFeedback({
            visible: true,
            type: 'success',
            title: `${trimmedName} created`,
            message: `Login ID ${res.authId}. No email address is stored for an admin, so pass this ID on by hand — default password ${DEFAULT_PASSWORD} until they change it.`,
          });
          setName('');
        },
        onError: (err) =>
          setFeedback({
            visible: true,
            type: 'error',
            title: 'Could not create admin',
            message: errorMessage(err),
          }),
      },
    );
  };

  return (
    <Card className="space-y-4">
      <p className="text-sm text-label">
        Create an admin account. Admins can manage staff, students, sections and
        fees. No email is stored for an admin, so the login ID below has to be
        handed over directly — the default password is nnpu123 until they change
        it.
      </p>

      <div>
        <FieldLabel htmlFor="admin-name">Admin name</FieldLabel>
        <Input
          id="admin-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Principal Rao"
          maxLength={80}
        />
      </div>

      <Button
        icon={UserPlus}
        onClick={submit}
        disabled={!valid}
        loading={isPending}
        className="w-full sm:w-auto"
      >
        Create admin
      </Button>

      {!schoolId ? (
        <p className="text-xs text-warning">
          Your account came back without a college id, so an admin cannot be
          created right now.
        </p>
      ) : null}

      {created ? (
        <Banner tone="success" title={`${created.name} created`}>
          Login ID {created.authId}. Nothing was emailed — pass this ID on by
          hand. Default password nnpu123 until they change it.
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
