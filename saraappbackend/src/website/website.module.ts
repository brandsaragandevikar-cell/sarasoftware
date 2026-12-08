import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { WebsiteAdminController } from './website-admin.controller';
import { WebsiteContentService } from './website-content.service';
import { WebsiteInquiriesService } from './website-inquiries.service';
import { WebsiteMediaService } from './website-media.service';
import { WebsitePublicController } from './website-public.controller';
import { WebsiteRevalidator } from './website-revalidator.service';

/** Public website content managed from CMS > Website (Phase 2). */
@Module({
  imports: [PrismaModule],
  controllers: [WebsitePublicController, WebsiteAdminController],
  providers: [WebsiteContentService, WebsiteInquiriesService, WebsiteMediaService, WebsiteRevalidator],
  exports: [WebsiteRevalidator],
})
export class WebsiteModule {}
