import { Module } from '@nestjs/common';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { PrismaModule } from '../prisma/prisma.module';
import { WebsiteModule } from '../website/website.module';
import { SearchAdminController, SearchController } from './search.controller';
import { SearchIndexService } from './search-index.service';
import { SearchService } from './search.service';

/** Product search. Meilisearch when MEILISEARCH_HOST is set, otherwise (or while it is down) the database. */
@Module({
  imports: [PrismaModule, PricingEngineModule, WebsiteModule],
  controllers: [SearchController, SearchAdminController],
  providers: [SearchService, SearchIndexService],
  exports: [SearchIndexService],
})
export class SearchModule {}
