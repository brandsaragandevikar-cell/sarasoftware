/// <reference types="multer" />
import {
  Body,
  Controller,
  HttpCode,
  Res,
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
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { ImportsService } from './imports.service';
import { DUPLICATE_POLICIES, type DuplicatePolicy } from './import-plan.util';
import { ApiTags, ApiBearerAuth, ApiConsumes, ApiBody, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../common/interfaces/jwt.interface';

/** A ZIP with photos can be large, but it is held in memory while it is read. */
const MAX_FILE_BYTES = 200 * 1024 * 1024;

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
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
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
        duplicates: { type: 'string', enum: [...DUPLICATE_POLICIES], description: 'What to do with existing SKUs' },
        skip_invalid: { type: 'string', enum: ['true', 'false'], description: 'Import the valid rows even if others have errors' },
      },
    },
  })
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: RequestWithUser,
    @Body('duplicates') duplicates?: string,
    @Body('skip_invalid') skipInvalid?: string,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.importsService.processImport(file, req.user.userId, {
      duplicates: this.duplicatePolicy(duplicates),
      skipInvalid: skipInvalid === 'true',
    });
  }

  @Post('preview')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Dry run: check the file and report what would happen, row by row. Changes nothing' })
  async previewFile(@UploadedFile() file: Express.Multer.File, @Body('duplicates') duplicates?: string) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.importsService.preview(file, this.duplicatePolicy(duplicates));
  }

  @Get('template')
  @ApiOperation({ summary: 'Excel template with a sample row and the allowed values' })
  async template(@Res() res: Response) {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="product-import-template.xlsx"');
    res.send(await this.importsService.template());
  }

  private duplicatePolicy(value?: string): DuplicatePolicy {
    const policy = DUPLICATE_POLICIES.find((p) => p === value);
    if (!policy) {
      throw new BadRequestException('Choose what to do with products that already exist: update, skip or reject');
    }
    return policy;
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
