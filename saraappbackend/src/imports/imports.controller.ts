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
import { ImportsService, type EditChoices } from './imports.service';
import { DUPLICATE_POLICIES, type DuplicatePolicy } from './import-plan.util';
import { ApiTags, ApiBearerAuth, ApiConsumes, ApiBody, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../common/interfaces/jwt.interface';

/** A ZIP with photos can be large, but it is held in memory while it is read. */
const MAX_FILE_BYTES = 200 * 1024 * 1024;
/** The CMS table holds at most 10,000 products */
const MAX_EXPORT_IDS = 20_000;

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

  @Get('export')
  @ApiOperation({ summary: 'Excel with all products and their current details, ready to edit and upload again' })
  async exportAll(@Res() res: Response) {
    const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="all-products-${date}.xlsx"`);
    res.send(await this.importsService.exportAll());
  }

  @Post('export')
  @HttpCode(200)
  @ApiOperation({ summary: 'Excel with the chosen products and every detail of the Edit Product screen, ready to edit and upload again' })
  @ApiBody({ schema: { type: 'object', properties: { product_ids: { type: 'array', items: { type: 'string' } } } } })
  async exportChosen(@Body('product_ids') ids: unknown, @Res() res: Response) {
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_EXPORT_IDS || !ids.every((id) => typeof id === 'string' && id.length <= 64)) {
      throw new BadRequestException('Choose the products to download.');
    }
    const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="products-${date}.xlsx"`);
    res.send(await this.importsService.exportAll(ids as string[]));
  }

  @Post('edit/preview')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Compare an edited "all products" Excel with the CMS: old and new value of every difference. Changes nothing' })
  previewEdit(@UploadedFile() file: Express.Multer.File, @Request() req: RequestWithUser) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.importsService.previewEdit(file, req.user.role);
  }

  @Post('edit')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Save the chosen rows of a checked Excel. choices = {"replace":[rows],"add":[rows],"remove":[rows]}' })
  edit(@UploadedFile() file: Express.Multer.File, @Request() req: RequestWithUser, @Body('check') check?: string, @Body('choices') choices?: string) {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!check) throw new BadRequestException('Check the file first');
    return this.importsService.processEdit(file, req.user, check, this.editChoices(choices));
  }

  private editChoices(raw: string | undefined): EditChoices {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw ?? '');
    } catch {
      parsed = null;
    }
    const lists = ['replace', 'add', 'remove'].map((key) => (parsed as Record<string, unknown> | null)?.[key]);
    if (!lists.every((l): l is number[] => Array.isArray(l) && l.every(Number.isInteger))) throw new BadRequestException('The choices are not valid');
    return { replace: lists[0], add: lists[1], remove: lists[2] };
  }

  @Get('last')
  @ApiOperation({ summary: 'Number of products, the latest upload and whether it can be undone' })
  async last() {
    return { last: await this.importsService.lastImport(), products_now: await this.importsService.countProducts() };
  }

  @Post(':id/undo')
  @HttpCode(200)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Put every product of the latest upload back as it was' })
  undo(@Param('id') id: string, @Request() req: RequestWithUser, @Body('force') force?: boolean) {
    return this.importsService.undo(id, req.user, force === true);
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
