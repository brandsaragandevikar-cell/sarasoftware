import { useState } from 'react';
import { Loader2, Plus, Trash2, UploadCloud } from 'lucide-react';
import { previewUrl } from '../pages/website/websiteApi';
import { useAuthStore } from '../store/authStore';
import { addPhoto, makeMain, removePhoto, type Photo } from '../utils/photoList';
import { storedPhotoUrl, uploadPhoto } from '../utils/productPhoto';
import { partTitle } from './product-row/styles';

/** The names under which the product form and a table row keep their photos */
export type PhotoGroup = 'system_images' | 'images';
type Change = (photos: Photo[]) => Photo[];

interface FormCallbacks {
  /** 1 = photos are on their way, -1 = they have arrived. The form saves only when nothing is on its way. */
  onBusy: (step: 1 | -1) => void;
  onError: (message: string) => void;
}

interface GroupProps extends FormCallbacks {
  title: string;
  hint: string;
  photos: Photo[];
  onChange: (change: Change) => void;
  /** Also takes the web address of a photo */
  byUrl?: boolean;
  note?: string | false;
}

function Group({ title, hint, photos, onChange, onBusy, onError, byUrl, note }: GroupProps) {
  const { token } = useAuthStore();
  const [busy, setBusy] = useState(false);
  const [address, setAddress] = useState('');
  const [addressError, setAddressError] = useState('');

  const track = async (work: () => Promise<void>) => {
    setBusy(true);
    onBusy(1);
    try {
      await work();
    } finally {
      onBusy(-1);
      setBusy(false);
    }
  };

  const upload = (files: File[]) =>
    track(async () => {
      const failed: string[] = [];
      for (const file of files) {
        try {
          const url = await uploadPhoto(file, token);
          onChange((list) => addPhoto(list, url));
        } catch (err) {
          failed.push(`Photo ${file.name}: ${(err as Error).message}`);
        }
      }
      if (failed.length) onError(failed.join(' • '));
    });

  const addAddress = () =>
    track(async () => {
      setAddressError('');
      try {
        const url = await storedPhotoUrl(address, token);
        onChange((list) => addPhoto(list, url));
        setAddress('');
      } catch (err) {
        setAddressError((err as Error).message);
      }
    });

  return (
    <div role="group" aria-label={title}>
      <h4 className={partTitle}>{title}</h4>
      <p className="mt-0.5 mb-3 text-xs text-ink-500">{photos.length > 1 ? 'Gold border = main photo. Click another photo to make it the main one.' : hint}</p>
      <div className="flex flex-wrap items-center gap-3">
        {photos.map((photo, i) => (
          <div key={photo.image_url} className="relative">
            <button
              type="button"
              aria-pressed={photo.is_primary}
              title={photo.is_primary ? 'Main photo' : 'Make this the main photo'}
              onClick={() => onChange((list) => makeMain(list, i))}
              className={`block w-16 h-16 rounded-lg overflow-hidden border-2 ${photo.is_primary ? 'border-gold-500' : 'border-fg/10'}`}
            >
              <img src={previewUrl(photo.image_url)} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
            </button>
            <button
              type="button"
              aria-label={`Remove photo ${i + 1}`}
              onClick={() => onChange((list) => removePhoto(list, i))}
              className="absolute -top-2 -right-2 p-1 rounded-full bg-surface-2 border border-fg/10 text-danger-400"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
        <label className="flex items-center gap-2 h-[42px] px-3 border border-dashed border-fg/20 rounded-lg text-sm text-info-400 hover:text-info-300 cursor-pointer">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
          {busy ? 'Uploading...' : 'Upload photos'}
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (files.length) void upload(files);
            }}
          />
        </label>
        {byUrl && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              aria-label="Photo URL"
              placeholder="Photo URL, e.g. https://..."
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault(); // Enter must not save the whole form
                if (address.trim() && !busy) void addAddress();
              }}
              className="w-full sm:w-72 h-[42px] bg-canvas border border-fg/10 rounded-lg px-2 text-[13px] text-heading focus:border-info-500 focus:outline-none"
            />
            <button type="button" disabled={busy || !address.trim()} onClick={() => void addAddress()} className="flex items-center gap-2 h-[42px] px-3 border border-fg/10 rounded-lg text-sm text-info-400 hover:bg-fg/5 disabled:opacity-50">
              <Plus className="w-4 h-4" /> Add URL
            </button>
            {addressError && <p role="alert" className="text-xs text-danger-400">{addressError}</p>}
          </div>
        )}
        {note && <p className="w-full text-xs text-warning-400">{note}</p>}
      </div>
    </div>
  );
}

interface PartProps extends FormCallbacks {
  photos: Photo[];
  onChange: (change: Change) => void;
}

/** Photos for our own work in the CMS (System details). Customers do not see them. */
export function SystemPhotos(props: PartProps) {
  return <Group title="Photo upload for system" hint="Only for this CMS. Customers do not see it." {...props} />;
}

/** Photos for customers on the website and the app (Website & app); also takes the web address of a photo. */
export function WebsitePhotos({ note, ...props }: PartProps & { note?: string | false }) {
  return <Group title="Photo upload for website" hint="Shown on the website and app. You can select many photos at once." byUrl note={note} {...props} />;
}
