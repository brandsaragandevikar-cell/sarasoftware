import { Module } from '@nestjs/common';
import { CollectionsService } from './collections.service';
import { CollectionsController } from './collections.controller';
import { PublicCollectionsController } from './public-collections.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { WebsiteModule } from '../website/website.module';

@Module({
  imports: [PrismaModule, WebsiteModule],
  controllers: [CollectionsController, PublicCollectionsController],
  providers: [CollectionsService],
  exports: [CollectionsService],
})
export class CollectionsModule {}
