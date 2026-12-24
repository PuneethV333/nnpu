import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useChangePassword } from '@/hooks/useProfile';
import { errorMessage } from '@/lib/errorMessage';
import {
  Banner,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
} from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

const MIN_PASSWORD_LENGTH = 8;

type FieldErrors = {
  oldPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
};

const PasswordField = ({
  id,
  label,
  value,
  onChange,
  error,
  placeholder,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  error?: string;
  placeholder: string;
  autoComplete: string;
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <Input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="pr-11"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute top-0 right-0 grid h-12 w-11 place-items-center text-subtle transition hover:text-label"
        >
          {visible ? (
            <EyeOff className="size-5" aria-hidden="true" />
          ) : (
            <Eye className="size-5" aria-hidden="true" />
          )}
        </button>
      </div>
      {error ? (
        <p
          id={`${id}-error`}
          className="mt-1.5 text-xs text-destructive-strong"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
};

export default function ChangePasswordPage() {
  usePageTitle('Change password');
  const navigate = useNavigate();
  const changePassword = useChangePassword();

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);

  const validate = (): boolean => {
    const next: FieldErrors = {};

    if (!oldPassword) {
      next.oldPassword = 'Enter your current password';
    }

    if (!newPassword) {
      next.newPassword = 'Enter a new password';
    } else if (newPassword.length < MIN_PASSWORD_LENGTH) {
      next.newPassword = `Must be at least ${MIN_PASSWORD_LENGTH} characters`;
    } else if (newPassword === oldPassword) {
      next.newPassword = 'New password must be different from the old one';
    }

    if (!confirmPassword) {
      next.confirmPassword = 'Confirm your new password';
    } else if (confirmPassword !== newPassword) {
      next.confirmPassword = 'Passwords do not match';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    try {
      await changePassword.mutateAsync({
        oldPassWord: oldPassword,
        newPassWord: newPassword,
      });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setErrors({});
      setShowSuccess(true);
    } catch (err) {
      setSubmitError(
        errorMessage(
          err,
          "Couldn't change password. Check your current password and try again.",
        ),
      );
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader
        title="Change password"
        subtitle={`Use at least ${MIN_PASSWORD_LENGTH} characters, and pick something you haven't used before.`}
        right={
          <Link
            to="/profile"
            className="inline-flex h-10 items-center rounded-xl border border-border bg-card px-4 text-sm font-semibold text-label transition hover:bg-muted"
          >
            Back to profile
          </Link>
        }
      />

      <form onSubmit={(e) => void handleSubmit(e)} noValidate>
        <Card className="space-y-4">
          <PasswordField
            id="current-password"
            label="Current password"
            value={oldPassword}
            onChange={(next) => {
              setOldPassword(next);
              if (errors.oldPassword) {
                setErrors((e) => ({ ...e, oldPassword: undefined }));
              }
            }}
            error={errors.oldPassword}
            placeholder="Enter current password"
            autoComplete="current-password"
          />

          <div className="h-px bg-muted" />

          <PasswordField
            id="new-password"
            label="New password"
            value={newPassword}
            onChange={(next) => {
              setNewPassword(next);
              if (errors.newPassword) {
                setErrors((e) => ({ ...e, newPassword: undefined }));
              }
            }}
            error={errors.newPassword}
            placeholder="Enter new password"
            autoComplete="new-password"
          />

          <PasswordField
            id="confirm-password"
            label="Confirm new password"
            value={confirmPassword}
            onChange={(next) => {
              setConfirmPassword(next);
              if (errors.confirmPassword) {
                setErrors((e) => ({ ...e, confirmPassword: undefined }));
              }
            }}
            error={errors.confirmPassword}
            placeholder="Re-enter new password"
            autoComplete="new-password"
          />
        </Card>

        {submitError ? (
          <Banner tone="danger" className="mt-4">
            {submitError}
          </Banner>
        ) : null}

        <Button
          type="submit"
          size="lg"
          loading={changePassword.isPending}
          className="mt-6 w-full"
        >
          Update Password
        </Button>
      </form>

      <Modal
        open={showSuccess}
        onClose={() => {
          setShowSuccess(false);
          navigate('/profile');
        }}
        title="Password changed successfully"
        size="sm"
        footer={
          <Button
            className="w-full"
            onClick={() => {
              setShowSuccess(false);
              navigate('/profile');
            }}
          >
            Done
          </Button>
        }
      >
        <div className="flex flex-col items-center py-3 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-[#ECFDF5]">
            <CheckCircle2
              className="size-8 text-[#10B981]"
              aria-hidden="true"
            />
          </span>
          <p className="mt-3 text-sm text-muted-foreground">
            Your password has been updated.
          </p>
        </div>
      </Modal>
    </div>
  );
}
