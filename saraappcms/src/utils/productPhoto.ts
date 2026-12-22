import { API_BASE, apiRequest } from './api';

/**
 * The link to save for a photo that was typed as a web address. The website shows only photos from our own storage,
 * so the server copies the photo there. "/uploads/..." links are already ours.
 */
export async function storedPhotoUrl(address: string, token: string): Promise<string> {
  const url = address.trim();
  if (url.startsWith('/uploads/')) return url;
  const res = await apiRequest<{ data?: { url: string } }>('/admin/products/image-from-url', token, { method: 'POST', body: JSON.stringify({ url }) });
  if (!res.data?.url) throw new Error('The photo could not be saved. Please try again.');
  return res.data.url;
}

/** Stores a chosen photo file and gives the link to save on the product. */
export async function uploadPhoto(file: File, token: string): Promise<string> {
  const body = new FormData();
  body.append('file', file);
  const res = await fetch(`${API_BASE}/admin/products/upload-image`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.data?.url) throw new Error(json.message || 'The photo could not be saved. Please try again.');
  return json.data.url;
}
