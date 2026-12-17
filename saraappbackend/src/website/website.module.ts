import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { WebsiteAdminController } from './website-admin.controller';
import { WebsiteContentService } from './website-content.service';
import { WebsiteInquiriesService } from './website-inquiries.service';
import { WebsiteMediaService } from './website-media.service';
import { WebsitePublicController } from './website-public.controller';
import { WebsiteRevalidator } from './website-revalidator.service';
import { IllustrativeGoldRatesService } from './illustrative-gold-rates.service';
import { IllustrativeGoldRatesPublicController } from './illustrative-gold-rates.controller';

/** Public website content managed from CMS > Website (Phase 2). */
@Module({
  imports: [PrismaModule, StorageModule],
  controllers: [WebsitePublicController, WebsiteAdminController, IllustrativeGoldRatesPublicController],
  providers: [WebsiteContentService, WebsiteInquiriesService, WebsiteMediaService, WebsiteRevalidator, IllustrativeGoldRatesService],
  exports: [WebsiteRevalidator],
})
export class WebsiteModule {}
