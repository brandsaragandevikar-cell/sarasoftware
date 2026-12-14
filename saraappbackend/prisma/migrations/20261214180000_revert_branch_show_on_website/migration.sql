-- Reverts 20261214170000_branch_show_on_website: every active branch (including MAIN)
-- is shown to customers again, and the show_on_website column is removed.
ALTER TABLE "Branch" DROP COLUMN IF EXISTS "show_on_website";
