import { Module } from '@nestjs/common';
import { ImageStorageService } from './image-storage.service';
import { StorageController } from './storage.controller';

@Module({
  controllers: [StorageController],
  providers: [ImageStorageService],
  exports: [ImageStorageService],
})
export class StorageModule {}
