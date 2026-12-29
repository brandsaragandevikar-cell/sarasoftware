import { useAuthStore } from '../../../store/authStore';
import { askText } from '../../../store/askStore';
import { notify } from '../../../utils/notify';
import { photoProblem, uploadWebsiteImage, type UploadedPhoto } from '../websiteApi';
import { shownSize } from './article';

export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';

/** Uploads a photo for the text of an article and gives the size it is shown in. Says itself what went wrong, then gives null. */
export async function uploadPhoto(file: File): Promise<UploadedPhoto | null> {
  const problem = photoProblem(file);
  if (problem) {
    notify.check(problem);
    return null;
  }
  try {
    const { url, ...size } = await uploadWebsiteImage(file, useAuthStore.getState().token);
    return { url, ...shownSize(size) };
  } catch (err) {
    notify.error(err, 'The photo could not be uploaded');
    return null;
  }
}

/** The text of a photo, for Google Images and for people who cannot see it. null = leave it as it is. */
export const askPhotoText = (start = '', no?: string) =>
  askText({ title: 'What is on the photo?', text: 'Google Images uses this text, and it is read to people who cannot see the photo.', label: 'Photo text', start, yes: 'Save text', no });
