import axios from 'axios';
import { cloudinaryUploadResponseSchema } from '@/types/cloudinary';
import { cloudinaryConfig } from '@/lib/env';
import { IMAGE_UPLOAD_TIMEOUT_MS } from './timeouts';

const PROFILE_PIC_FOLDER = 'profile-pics';
const ANNOUNCEMENT_IMAGE_FOLDER = 'announcements';

/**
 * Uploads one image to Cloudinary with the unsigned preset and returns its
 * delivery URL. Uses bare axios so our bearer token never leaves for a
 * third-party host. Content-Type is left unset so the browser adds the
 * multipart boundary.
 */
export const uploadImage = async (
  file: File,
  folder: string,
): Promise<string> => {
  const { cloudName, uploadPreset } = cloudinaryConfig;

  if (!cloudName || !uploadPreset) {
    throw new Error(
      'Image uploads are not configured. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET.',
    );
  }

  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', uploadPreset);
  form.append('folder', folder);

  const res = await axios.post(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    form,
    { timeout: IMAGE_UPLOAD_TIMEOUT_MS },
  );

  return cloudinaryUploadResponseSchema.parse(res.data).secure_url;
};

export const uploadProfileImage = (file: File): Promise<string> =>
  uploadImage(file, PROFILE_PIC_FOLDER);

export const uploadAnnouncementImage = (file: File): Promise<string> =>
  uploadImage(file, ANNOUNCEMENT_IMAGE_FOLDER);
