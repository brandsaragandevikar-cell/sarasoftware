import { Module } from '@nestjs/common';
import { BranchesService } from './branches.service';
import { BranchesController } from './branches.controller';
import { PublicBranchesController } from './public-branches.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { WebsiteModule } from '../website/website.module';

@Module({
  imports: [PrismaModule, WebsiteModule],
  controllers: [BranchesController, PublicBranchesController],
  providers: [BranchesService],
  exports: [BranchesService],
})
export class BranchesModule {}
