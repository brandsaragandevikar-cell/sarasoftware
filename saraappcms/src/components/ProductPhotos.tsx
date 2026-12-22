import { useState } from 'react';
import { Loader2, Plus, Trash2, UploadCloud } from 'lucide-react';
import { previewUrl } from '../pages/website/websiteApi';
import { useAuthStore } from '../store/authStore';
import { addPhoto, makeMain, removePhoto, type Photo } from '../utils/photoList';
import { storedPhotoUrl, uploadPhoto } from '../utils/productPhoto';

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
      <h4 className="text-[13px] font-semibold text-heading">{title}</h4>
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

interface ProductPhotosProps extends FormCallbacks {
  photos: Record<PhotoGroup, Photo[]>;
  onChange: (group: PhotoGroup, change: Change) => void;
  websiteNote?: string | false;
}

/** The two kinds of photos of one product: for our own work in the CMS, and for customers. */
export function ProductPhotos({ photos, onChange, websiteNote, ...form }: ProductPhotosProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
      <div className="pb-5 lg:pb-0 lg:pr-5">
        <Group title="Photo upload for system" hint="Only for this CMS. Customers do not see it." photos={photos.system_images} onChange={(change) => onChange('system_images', change)} {...form} />
      </div>
      <div className="border-t lg:border-t-0 lg:border-l border-fg/10 pt-5 lg:pt-0 lg:pl-5">
        <Group title="Photo upload for website" hint="Shown on the website and app. You can select many photos at once." photos={photos.images} onChange={(change) => onChange('images', change)} byUrl note={websiteNote} {...form} />
      </div>
    </div>
  );
}
