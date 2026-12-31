-- Customers can filter products by branch.
-- Rebuild the search index so every document carries the branches where the product is in stock
INSERT INTO "SearchOutbox" ("product_id") VALUES (NULL);
