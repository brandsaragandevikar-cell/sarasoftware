# Uploaded photos as WebP: result

Date: 30 December 2026. Branch: `feat/webp-photos`. Not live. The database, the CMS and the website did not change.

## What happens with an uploaded photo
One step for all places (`saraappbackend/src/storage/optimize-photo.util.ts`): product photos from the form, from a link and from an Excel or ZIP, and the photos of the website content (banners, offers, gallery, blog).

- **JPG, JPEG and PNG become WebP**, quality 90, without visible loss. See-through parts of a PNG stay.
- **Compressed already: nothing happens.** The file stays exactly as it is when it is a WebP, or when WebP would not make it at least 10% smaller.
- **At most 2000 pixels.** Smaller photos keep their size in pixels. For website content only the width has a limit, so a long picture with text stays readable.
- **Upright, and without the place where the photo was taken.** A photo that needs one of these, is over the limit or has colours for print (CMYK) is always saved again.

Before: product photos were JPG, quality 80, at most 1600 pixels. Website photos were WebP, quality 82, and a WebP was compressed again.

## Decisions
- **Without any loss is not possible for a JPG:** such a WebP was almost twice as large (6.9 MB became 12.3 MB on average of ten camera photos).
- **2000 pixels, chosen by the owner:** the largest photo here needs 43 MB of memory that way, and 390 MB in full size. The server on Render has little memory.
- Photos that are already saved do not change.

## Checks
- Server: 598 unit tests and 39 database tests. The 20 tests with a real Meilisearch server were not run. CMS: 80 browser tests.
- Real uploads through a running test server, for products and for website content: camera JPG 6109 KB to 218 KB, PNG 5769 KB to 890 KB, a sideways phone photo upright, a live product photo and a WebP untouched, a file that is no photo refused.

## Missing product photos on the live website
39 of the 344 products showed no photo: 78 links end in `.JPG`, and the files in `saraappbackend/public/uploads/products` ended in `.jpg`. Windows takes both for the same name, the live server (Linux) does not. The 78 files now have the name of their link; the photos and the database did not change. All 704 links of 30 December 2026 have a file. The photos appear after the next deploy of `sara-backend`.
