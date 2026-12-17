import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ImageStorageService } from './image-storage.service';

@ApiTags('Image storage')
@Controller('api/storage')
export class StorageController {
  constructor(private readonly storage: ImageStorageService) {}

  @Get('status')
  @ApiOperation({ summary: 'Image storage state: ok, off (saved on the server only) or error' })
  async status() {
    return { storage: await this.storage.status() };
  }
}
