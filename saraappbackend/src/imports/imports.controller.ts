/// <reference types="multer" />
import {
  Controller,
  Post,
  Get,
  Param,
  Query,
  UseInterceptors,
  UploadedFile,
  UseGuards,
  Request,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ImportsService } from './imports.service';
import { ApiTags, ApiBearerAuth, ApiConsumes, ApiBody, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../common/interfaces/jwt.interface';

interface RequestWithUser {
  user: AuthenticatedUser;
}

@ApiTags('Admin Product Imports')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRODUCT_MANAGER)
@Controller('api/admin/products/import')
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload bulk product CSV/Excel file' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'A ZIP, CSV, or XLSX file containing products',
        },
      },
    },
  })
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: RequestWithUser,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.importsService.processImport(file, req.user.userId);
  }

  @Get('history')
  @ApiOperation({ summary: 'Get history of product CSV imports' })
  @ApiResponse({ status: 200, description: 'List of bulk upload import logs' })
  async getImports(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 20;
    return this.importsService.findAll(pageNum, limitNum);
  }

  @Get('history/:id')
  @ApiOperation({ summary: 'Get detailed log of a specific product import' })
  async getImportById(@Param('id') id: string) {
    return this.importsService.findOne(id);
  }
}
