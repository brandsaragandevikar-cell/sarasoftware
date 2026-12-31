# Pictures of the collections, and "Bridal 2027"

Date: 31 December 2026. Branch: `feat/collection-pictures`. Not live.

## What visitors get
- The six collections show a picture on the home page and on the Collections page, instead of the SARA logo. The same picture is the background at the top of the page of a collection.
- "Bridal 2026" is called "Bridal 2027". Its address is `/collections/bridal`, without a year, so next year only the name changes, in the CMS. The old address `/collections/bridal-2026` forwards to it.
- The text at the top of a collection page is easy to read on any photo: the photo is darker behind the text.
- On phones the photo of a collection is sharp: the website asked for a photo half as wide as the screen, and the card is as wide as the screen.

## The pictures
**They are made by a computer. They are not photos of real products**, and a customer cannot buy exactly these pieces.

- Files: `docs/15-collection-pictures/pictures/`, WebP, 1200 x 900 pixels (4:3, the shape of the card).
- Made on the shop's computer with the open model Z-Image-Turbo (licence Apache 2.0, business use allowed). No costs.
- One look for all: jewellery on dark purple velvet, like the large banners of the home page. No people, no text, no logos, no gods.

## Putting it live
1. Merge the branch. Render then updates the server and the website. The server changes the name and the address of the Bridal collection by itself (migration `20261230120000_bridal_collection_2027`). A name that staff changed before stays.
2. Open the CMS, **Collections**. For each collection: pencil, **Upload image**, choose the file with the same name, **Save Collection**.
3. Open the home page. The pictures appear within 5 minutes.

The upload also works before step 1. If the website is updated some minutes before the server, the page of the Bridal collection is missing for that time.

## Not changed
- The mobile app: its start page has its own banner text "BRIDAL COLLECTION 2026". It needs a new version of the app.

## Checks
- Website: 114 tests and the type check. Build and pages in Chrome at 1440, 820 and 390 pixels, with the live data and the new pictures: six pictures on the home page, new name in the menu and the sitemap, old address forwards.
- Database step on an empty test database: renames, keeps a name that staff changed, does nothing when the address "bridal" is taken.
- Not run: the tests of the server and the CMS (there only the first data, an example text and the database step changed). The upload in the live CMS.
