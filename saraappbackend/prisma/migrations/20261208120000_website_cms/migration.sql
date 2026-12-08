-- Phase 2: public website content managed from the CMS.
-- Purely additive: new tables, plus new NULLABLE columns on "Category" and "Branch".
-- No existing column, row or constraint is changed. Statements are idempotent so a
-- partially applied run can be retried safely.

-- CreateEnum
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'WebsiteInquiryStatus') THEN
    CREATE TYPE "WebsiteInquiryStatus" AS ENUM ('NEW', 'CONTACTED', 'CLOSED', 'SPAM');
  END IF;
END $$;

-- AlterTable: optional parent for sub-categories
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "parent_id" TEXT;

-- AlterTable: optional public website details for branches
ALTER TABLE "Branch" ADD COLUMN IF NOT EXISTS "slug" TEXT,
ADD COLUMN IF NOT EXISTS "whatsapp" TEXT,
ADD COLUMN IF NOT EXISTS "email" TEXT,
ADD COLUMN IF NOT EXISTS "opening_hours" TEXT,
ADD COLUMN IF NOT EXISTS "map_url" TEXT,
ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "image_url" TEXT,
ADD COLUMN IF NOT EXISTS "website_description" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "WebsiteSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "tagline" TEXT,
    "phone_display" TEXT,
    "phone_tel" TEXT,
    "whatsapp_number" TEXT,
    "email" TEXT,
    "instagram_url" TEXT,
    "facebook_url" TEXT,
    "youtube_url" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WebsiteAnnouncement" (
    "id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "start_date" DATE,
    "end_date" DATE,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteAnnouncement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WebsiteBanner" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "eyebrow" TEXT,
    "image_desktop" TEXT NOT NULL,
    "image_mobile" TEXT,
    "alt_text" TEXT,
    "link" TEXT,
    "button_text" TEXT,
    "position" TEXT NOT NULL DEFAULT 'HOME_HERO',
    "start_date" DATE,
    "end_date" DATE,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteBanner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WebsiteOffer" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "image_url" TEXT,
    "alt_text" TEXT,
    "link" TEXT,
    "terms" TEXT,
    "start_date" DATE,
    "end_date" DATE,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WebsiteTestimonial" (
    "id" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "city" TEXT,
    "rating" INTEGER,
    "message" TEXT NOT NULL,
    "image_url" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteTestimonial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WebsiteFaq" (
    "id" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "category" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteFaq_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WebsitePage" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "content" TEXT NOT NULL,
    "seo_title" TEXT,
    "seo_description" TEXT,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsitePage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WebsiteBlogPost" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "excerpt" TEXT,
    "cover_image" TEXT,
    "content" TEXT NOT NULL,
    "author" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "published_at" TIMESTAMP(3),
    "seo_title" TEXT,
    "seo_description" TEXT,
    "status" "Status" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteBlogPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WebsiteGalleryItem" (
    "id" TEXT NOT NULL,
    "title" TEXT,
    "image_url" TEXT NOT NULL,
    "video_url" TEXT,
    "category" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteGalleryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WebsiteInquiry" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "message" TEXT,
    "details" JSONB,
    "branch_name" TEXT,
    "product_name" TEXT,
    "product_sku" TEXT,
    "source_page" TEXT,
    "status" "WebsiteInquiryStatus" NOT NULL DEFAULT 'NEW',
    "staff_notes" TEXT,
    "fingerprint" TEXT,
    "ip_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebsiteInquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Category_parent_id_idx" ON "Category"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Branch_slug_key" ON "Branch"("slug");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WebsiteAnnouncement_status_sort_order_idx" ON "WebsiteAnnouncement"("status", "sort_order");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WebsiteBanner_position_status_sort_order_idx" ON "WebsiteBanner"("position", "status", "sort_order");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WebsiteOffer_status_sort_order_idx" ON "WebsiteOffer"("status", "sort_order");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WebsiteTestimonial_status_sort_order_idx" ON "WebsiteTestimonial"("status", "sort_order");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WebsiteFaq_status_sort_order_idx" ON "WebsiteFaq"("status", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "WebsitePage_slug_key" ON "WebsitePage"("slug");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "WebsiteBlogPost_slug_key" ON "WebsiteBlogPost"("slug");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WebsiteBlogPost_status_published_at_idx" ON "WebsiteBlogPost"("status", "published_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WebsiteGalleryItem_status_sort_order_idx" ON "WebsiteGalleryItem"("status", "sort_order");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WebsiteInquiry_status_created_at_idx" ON "WebsiteInquiry"("status", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WebsiteInquiry_fingerprint_created_at_idx" ON "WebsiteInquiry"("fingerprint", "created_at");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Category_parent_id_fkey') THEN
    ALTER TABLE "Category" ADD CONSTRAINT "Category_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
