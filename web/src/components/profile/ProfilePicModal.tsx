import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, Image as ImageIcon, LoaderCircle } from 'lucide-react';
import { useUpdateProfilePic } from '@/hooks/useUsers';
import { useToast } from '@/hooks/useToast';
import { cloudinaryConfig } from '@/lib/env';
import { errorMessage } from '@/lib/errorMessage';
import { Button } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

/**
 * The "change your picture" popup.
 *
 * Self-contained like the app's version: picking, uploading and the backend
 * write are one user action. The bytes go straight to Cloudinary and only the
 * resulting URL reaches our backend — see `src/api/cloudinary.ts`.
 */
export const ProfilePicModal = ({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) => {
  const { mutate: updateProfilePic, isPending } = useUpdateProfilePic();
  const { showToast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const close = () => {
    if (isPending) return;
    setError(null);
    onClose();
  };

  const pick = (source: 'library' | 'camera') => {
    // Checked before the picker opens: an unset cloud name only fails once the
    // photo has been chosen, which reads as "my upload failed" rather than
    // "this build was never configured".
    if (!cloudinaryConfig.cloudName || !cloudinaryConfig.uploadPreset) {
      setError(
        'Image uploads are not set up in this build. Ask an admin to configure Cloudinary.',
      );
      return;
    }
    setError(null);
    if (source === 'camera') cameraRef.current?.click();
    else libraryRef.current?.click();
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    updateProfilePic(file, {
      onSuccess: () => {
        showToast({
          tone: 'success',
          title: 'Profile picture updated',
        });
        onClose();
      },
      onError: (err) => setError(errorMessage(err, 'Upload failed.')),
    });
  };

  return (
    <Modal open={open} onClose={close} title="Change profile picture" size="sm">
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Pick a new photo. Everyone who sees your name in the portal sees this
          picture.
        </p>

        {isPending ? (
          <div className="flex flex-col items-center py-4">
            <LoaderCircle
              className="size-5 animate-spin text-accent"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm text-muted-foreground">
              Uploading your picture…
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <Button
              icon={ImageIcon}
              className="w-full"
              onClick={() => pick('library')}
            >
              Choose from gallery
            </Button>
            <Button
              variant="secondary"
              icon={Camera}
              className="w-full"
              onClick={() => pick('camera')}
            >
              Take a photo
            </Button>
          </div>
        )}

        {error ? (
          <p
            role="alert"
            className="text-center text-xs leading-relaxed text-destructive-strong"
          >
            {error}
          </p>
        ) : null}

        <div className="flex justify-center">
          <button
            type="button"
            onClick={close}
            disabled={isPending}
            className="text-sm font-semibold text-muted-foreground hover:text-label disabled:opacity-50"
          >
            Cancel
          </button>
        </div>

        <input
          ref={libraryRef}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Choose a profile picture from your device"
          onChange={onFileChange}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="user"
          className="sr-only"
          aria-label="Take a profile picture"
          onChange={onFileChange}
        />
      </div>
    </Modal>
  );
};
