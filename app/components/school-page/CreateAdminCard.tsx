import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '@/src/hooks/useAuth';
import { useCreateAdmin } from '@/src/hooks/useOnboarding';
import { errorMessage } from '@/src/libs/errorMessage';
import { Banner, Card, Field, PrimaryButton } from '@/components/ui/Primitives';
import type { CreatedUser } from '@/src/types/onboarding';
import { AttendanceStatusModal } from '@/components/attendance-page/AttendanceStatusModal';

/** The shared default password every staff account is minted with. */
const DEFAULT_PASSWORD = 'nnpu123';

/**
 * Create an admin account.
 *
 * `POST /onboarding/create-admin` is admin-guarded, so only an existing admin
 * can create another one. Unlike `createTeacher`, an admin carries no email and
 * no subject list — the login ID below has to be handed over directly, with the
 * shared default password until the new admin changes it.
 */
const CreateAdminCard = () => {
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
    <Card className="p-4">
      <Text className="text-sm text-gray-600">
        Create an admin account. Admins can manage staff, students, sections and
        fees. No email is stored for an admin, so the login ID below has to be
        handed over directly — the default password is nnpu123 until they change
        it.
      </Text>

      <View className="mt-4">
        <Field
          label="Admin name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Principal Rao"
          maxLength={80}
          autoCapitalize="words"
        />
      </View>

      <PrimaryButton
        label="Create admin"
        icon="user-plus"
        onPress={submit}
        disabled={!valid}
        loading={isPending}
      />

      {!schoolId ? (
        <Text className="text-xs text-amber-600 mt-2">
          Your account came back without a college id, so an admin cannot be
          created right now.
        </Text>
      ) : null}

      {created ? (
        <View className="mt-4">
          <Banner tone="success" title={`${created.name} created`}>
            Login ID {created.authId}. Nothing was emailed — pass this ID on by
            hand. Default password nnpu123 until they change it.
          </Banner>
        </View>
      ) : null}

      <AttendanceStatusModal
        visible={feedback.visible}
        type={feedback.type}
        title={feedback.title}
        message={feedback.message}
        onClose={() => setFeedback((f) => ({ ...f, visible: false }))}
        onRetry={
          feedback.type === 'error'
            ? () => {
                // A failed create wrote nothing (single transaction), so it is
                // safe to repeat.
                setFeedback((f) => ({ ...f, visible: false }));
                submit();
              }
            : undefined
        }
      />
    </Card>
  );
};

export default CreateAdminCard;
