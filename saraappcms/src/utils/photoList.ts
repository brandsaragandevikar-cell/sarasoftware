/** The photos of one product as the forms hold them: in order, one of them the main photo. */
export interface Photo {
  image_url: string;
  is_primary: boolean;
}

/** A photo that is there already is not added again. */
export const addPhoto = (photos: Photo[], image_url: string): Photo[] =>
  photos.some((p) => p.image_url === image_url) ? photos : [...photos, { image_url, is_primary: photos.length === 0 }];

export const makeMain = (photos: Photo[], index: number): Photo[] => photos.map((p, i) => ({ ...p, is_primary: i === index }));

/** When the main photo goes, the first one left takes its place. */
export const removePhoto = (photos: Photo[], index: number): Photo[] => {
  const rest = photos.filter((_, i) => i !== index);
  return rest.some((p) => p.is_primary) ? rest : makeMain(rest, 0);
};

export const linksMainFirst = (photos: Photo[]): string[] =>
  [...photos].sort((a, b) => Number(b.is_primary) - Number(a.is_primary)).map((p) => p.image_url);
