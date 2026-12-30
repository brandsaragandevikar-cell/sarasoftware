-- Blog in the CMS: categories, top banner, visual editor / own HTML and CSS, earlier addresses. Only additions.

-- CreateEnum
CREATE TYPE "WebsiteBlogFormat" AS ENUM ('TEXT', 'RICH', 'HTML');

-- AlterTable
ALTER TABLE "WebsiteBlogPost" ADD COLUMN     "banner_image" TEXT,
ADD COLUMN     "content_css" TEXT,
ADD COLUMN     "content_format" "WebsiteBlogFormat" NOT NULL DEFAULT 'TEXT',
ADD COLUMN     "focus_keyword" TEXT,
ADD COLUMN     "old_addresses" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "WebsiteBlogCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteBlogCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_BlogPostCategories" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "WebsiteBlogCategory_name_key" ON "WebsiteBlogCategory"("name");

-- CreateIndex
CREATE UNIQUE INDEX "WebsiteBlogCategory_slug_key" ON "WebsiteBlogCategory"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "_BlogPostCategories_AB_unique" ON "_BlogPostCategories"("A", "B");

-- CreateIndex
CREATE INDEX "_BlogPostCategories_B_index" ON "_BlogPostCategories"("B");

-- AddForeignKey
ALTER TABLE "_BlogPostCategories" ADD CONSTRAINT "_BlogPostCategories_A_fkey" FOREIGN KEY ("A") REFERENCES "WebsiteBlogCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BlogPostCategories" ADD CONSTRAINT "_BlogPostCategories_B_fkey" FOREIGN KEY ("B") REFERENCES "WebsiteBlogPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Only the backend (the table owner) may use these; Supabase's public API must not see them.
ALTER TABLE "WebsiteBlogCategory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_BlogPostCategories" ENABLE ROW LEVEL SECURITY;
