/** Writing a checked product Excel: only the details that differ, photos and recommended products included. */
import { Prisma } from '@prisma/client';
import type { PlannedRow } from './import-plan.util';
import type { EditRow, ProductPatch } from './edit-plan.util';

export type OldProduct = Prisma.ProductGetPayload<{ include: { components: true; branches: true; images: true; recommendations: true } }>;

/** Website photos, the first one the main photo */
const photoRows = (links: string[]) => links.map((image_url, i) => ({ image_url, is_primary: i === 0, sort_order: i }));
const recommendationRows = (ids: string[]) => ids.map((recommended_product_id, i) => ({ recommended_product_id, sort_order: i }));

/** Writes only the details that differ. Stock numbers of branches that stay are kept. */
export function patchData(old: OldProduct, patch: ProductPatch): Prisma.ProductUpdateInput {
  const metadata = { ...(old.metadata as object | null) } as Record<string, unknown>;
  for (const key of patch.removeMetadata) delete metadata[key];
  Object.assign(metadata, patch.metadata);
  const attributes = { ...(old.attributes as object | null) } as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch.attributes)) {
    if (value === null) delete attributes[key];
    else attributes[key] = value;
  }
  const wanted = patch.branchIds;
  return {
    ...patch.fields,
    updated_at: new Date(),
    ...(patch.removeMetadata.length || Object.keys(patch.metadata).length ? { metadata: metadata as Prisma.InputJsonObject } : {}),
    ...(Object.keys(patch.attributes).length ? { attributes: attributes as Prisma.InputJsonObject } : {}),
    ...(wanted
      ? {
          branches: {
            deleteMany: { branch_id: { notIn: wanted } },
            updateMany: { where: { branch_id: { in: wanted } }, data: { availability_status: 'ACTIVE' } },
            create: wanted.filter((id) => !old.branches.some((b) => b.branch_id === id)).map((branch_id) => ({ stock_quantity: 1, branch: { connect: { id: branch_id } } })),
          },
        }
      : {}),
    ...(patch.components ? { components: { deleteMany: {}, create: patch.components as never } } : {}),
    ...(patch.images ? { images: { deleteMany: {}, create: photoRows(patch.images) } } : {}),
    ...(patch.recommendedIds ? { recommendations: { deleteMany: {}, create: recommendationRows(patch.recommendedIds) } } : {}),
  } as Prisma.ProductUpdateInput;
}

/** A whole row over an existing product. A product that was deleted starts empty again, only its photos stay. */
export function wholeProductData(old: OldProduct, product: NonNullable<PlannedRow['product']>, restores: boolean): Prisma.ProductUpdateInput {
  const { fields, metadata, attributes, branchIds, components, imageUrl, images, recommendedIds } = product;
  const empty = {
    description: null, short_description: null, keywords: [], category_id: null, collection_id: null, brand: null,
    product_type: 'JEWELLERY', status: 'ACTIVE', is_featured: false, gross_weight: null, net_weight: null,
  };
  const replaced = <T>(rows: T[] | undefined) => (rows?.length || restores ? { deleteMany: {}, create: rows ?? [] } : undefined);
  return {
    ...(restores ? empty : {}),
    ...fields,
    is_deleted: false,
    metadata: { ...(restores ? {} : (old.metadata as object | null)), ...metadata } as Prisma.InputJsonObject,
    attributes: restores && !attributes ? Prisma.DbNull : attributes ? { ...(restores ? {} : (old.attributes as object | null)), ...attributes } : undefined,
    branches: replaced(branchIds?.map((branch_id) => ({ branch_id, stock_quantity: 1 }))),
    components: replaced(components),
    // The product Excel gives the whole list; a template's photo link only fills a gap, existing photos stay
    images: images?.length
      ? { deleteMany: {}, create: photoRows(images) }
      : imageUrl && old.images.length === 0
        ? { create: [{ image_url: imageUrl, is_primary: true }] }
        : undefined,
    recommendations: recommendedIds ? { deleteMany: {}, create: recommendationRows(recommendedIds) } : undefined,
  } as unknown as Prisma.ProductUpdateInput;
}

/** A web address, not a photo in our own storage yet */
const isWebLink = (link: string) => !link.startsWith('/uploads/');

/**
 * Copies every new web photo link of the chosen rows into our own storage and puts the stored link in its place.
 * The website shows only stored photos. One link that cannot be stored stops the upload before anything is saved.
 */
export async function storePhotoLinks(rows: Array<Pick<EditRow, 'sku' | 'patch' | 'product'>>, save: (link: string) => Promise<string>): Promise<void> {
  const lists = rows.flatMap((row) => {
    const own: Array<{ sku: string; links: string[] | undefined; put: (links: string[]) => void }> = [];
    for (const holder of [row.patch, row.product]) {
      if (!holder) continue;
      own.push({ sku: row.sku, links: holder.images, put: (links) => (holder.images = links) });
      const fields = holder.fields as { system_photos?: unknown };
      if (Array.isArray(fields.system_photos)) own.push({ sku: row.sku, links: fields.system_photos as string[], put: (links) => (fields.system_photos = links) });
    }
    return own;
  });
  const stored = new Map<string, string>();
  for (const { sku, links } of lists) {
    for (const link of links ?? []) {
      if (!isWebLink(link) || stored.has(link)) continue;
      try {
        stored.set(link, await save(link));
      } catch (error) {
        throw new Error(`${sku}: the photo ${link} could not be saved (${error instanceof Error ? error.message : String(error)})`);
      }
    }
  }
  for (const { links, put } of lists) if (links) put(links.map((link) => stored.get(link) ?? link));
}
