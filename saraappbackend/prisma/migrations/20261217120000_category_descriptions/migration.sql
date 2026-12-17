-- Short descriptions for the jewellery categories (website category pages, mobile app, CMS).
-- Only fills categories whose description is empty, so text written in the CMS is never overwritten.
UPDATE "Category" AS c
SET "description" = v."description", "updated_at" = CURRENT_TIMESTAMP
FROM (VALUES
    ('accessories', 'Elegant accessories to complete your everyday and festive look.'),
    ('bajubandh', 'Traditional armlets that add a regal touch to bridal and festive wear.'),
    ('bandi', 'Head ornaments with a centre tikka and side chains, made for brides and celebrations.'),
    ('bangles', 'Classic and contemporary bangles for daily wear, festivals and weddings.'),
    ('bracelets', 'Graceful bracelets, from simple everyday styles to statement designs.'),
    ('broaches', 'Decorative brooches to brighten sarees, sherwanis and formal outfits.'),
    ('chain', 'Versatile chains in fine and bold designs, to wear alone or with a pendant.'),
    ('chudi-bangles', 'Slim chudi bangles to stack for festive, bridal and everyday looks.'),
    ('coins-bullion', 'Coins and bars for gifting, auspicious occasions and savings.'),
    ('copper-kadli', 'Simple copper kadlis for comfortable everyday wear.'),
    ('earrings', 'Studs, drops, jhumkas and more, for every outfit and occasion.'),
    ('frames', 'Devotional frames for your home temple and for gifting.'),
    ('juda', 'Ornamental juda pieces that dress up a bun for weddings and festivals.'),
    ('kada', 'Bold, finely crafted kadas with a timeless traditional look.'),
    ('kanser', 'Ear chains that support heavy earrings and add a graceful traditional finish.'),
    ('lucky', 'Link and chain bracelets, from bold classic patterns to delicate modern designs.'),
    ('maang-tikka', 'Maang tikkas that frame the face beautifully for weddings and festivals.'),
    ('mangalsutra', 'Traditional and modern mangalsutras that celebrate the bond of marriage.'),
    ('mangalsutra-pendant', 'Pendants for your mangalsutra, in classic and contemporary designs.'),
    ('manglasutra', 'Traditional and modern mangalsutras that celebrate the bond of marriage.'),
    ('mini-set', 'Light necklace sets for small functions, gifting and everyday elegance.'),
    ('mini-set-earring', 'Dainty earrings designed to pair with our mini sets.'),
    ('murti', 'Devotional murtis and frames for your home temple and for gifting.'),
    ('nathni', 'Traditional nose rings for brides, festivals and special occasions.'),
    ('nazariya', 'Traditional nazariyas for little ones, a thoughtful gift for a new baby.'),
    ('necklace', 'Necklaces for every moment, from light daily wear to grand bridal designs.'),
    ('necklace-earring', 'Necklaces with matching earrings, for a complete and coordinated look.'),
    ('necklace-set', 'Coordinated necklace sets for weddings, receptions and festive evenings.'),
    ('nose-pin', 'Delicate nose pins, from tiny everyday studs to sparkling designs.'),
    ('payal', 'Graceful payals, from simple daily designs to festive styles.'),
    ('pendant', 'Pendants in floral, devotional and modern designs for everyday wear.'),
    ('pendant-set', 'Pendants with matching earrings, light enough for work and celebrations.'),
    ('pocha', 'Traditional hand ornaments that join the bracelet to the rings, loved by brides.'),
    ('rings', 'Traditional & modern gold and diamond rings'),
    ('shangar', 'Traditional shangar pieces for festivals, weddings and auspicious occasions.'),
    ('thushi', 'Traditional Maharashtrian chokers with closely woven beads.'),
    ('tikka', 'Classic tikkas for the forehead, for festive and bridal dressing.'),
    ('watch', 'Elegant watches for daily wear, gifting and special occasions.')
) AS v("slug", "description")
WHERE c."slug" = v."slug"
  AND COALESCE(TRIM(c."description"), '') = '';
