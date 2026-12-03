import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PieceStatus, Role, VoucherStatus } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { BarcodeDeptService } from './barcode-dept.service';
import {
  CorrectPieceWeightDto,
  CreateBarcodeInwardDto,
  CreateBarcodeOutwardDto,
  TagPieceDto,
} from './dto/barcode-dept.dto';

@ApiTags('Barcode Department (MAIN)')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api/barcode-dept')
export class BarcodeDeptController {
  constructor(private readonly barcodeDeptService: BarcodeDeptService) {}

  @Post('inwards')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.BARCODE_OPERATOR)
  @ApiOperation({ summary: 'Create Barcode Inward receipt from a Posted Purchase Inward' })
  createInward(
    @Request() req: any,
    @Body() dto: CreateBarcodeInwardDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (idempotencyKey && !dto.request_key) dto.request_key = idempotencyKey;
    return this.barcodeDeptService.createBarcodeInward(req.user, dto);
  }

  @Post('inwards/:id/post')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.BARCODE_OPERATOR)
  postInward(@Request() req: any, @Param('id') id: string) {
    return this.barcodeDeptService.postBarcodeInward(req.user, id);
  }

  @Get('inwards')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.BARCODE_OPERATOR,
    Role.PURCHASE_OPERATOR,
  )
  listInwards() {
    return this.barcodeDeptService.listBarcodeInwards();
  }

  @Get('inwards/:id')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.BARCODE_OPERATOR,
    Role.PURCHASE_OPERATOR,
  )
  getInward(@Param('id') id: string) {
    return this.barcodeDeptService.getBarcodeInwardById(id);
  }

  @Get('pieces')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.BARCODE_OPERATOR)
  listPieces(@Request() req: any, @Query('status') status?: PieceStatus) {
    return this.barcodeDeptService.listBarcodePieces(req.user, status);
  }

  @Post('pieces/:pieceId/tag')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.BARCODE_OPERATOR)
  @ApiOperation({ summary: 'Verify physical weight, generate unique barcode, and detect mismatch block' })
  tagPiece(@Request() req: any, @Param('pieceId') pieceId: string, @Body() dto: TagPieceDto) {
    return this.barcodeDeptService.tagPiece(req.user, pieceId, dto);
  }

  @Post('pieces/:pieceId/reprint')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.BARCODE_OPERATOR)
  @ApiOperation({ summary: 'Reprint existing barcode label without modifying barcode or stock' })
  reprintLabel(@Request() req: any, @Param('pieceId') pieceId: string) {
    return this.barcodeDeptService.reprintLabel(req.user, pieceId);
  }

  @Post('pieces/:pieceId/correct-weight')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER)
  @ApiOperation({ summary: 'Authorized weight correction with mandatory audit reason and unblock' })
  correctWeight(
    @Request() req: any,
    @Param('pieceId') pieceId: string,
    @Body() dto: CorrectPieceWeightDto,
  ) {
    return this.barcodeDeptService.correctWeight(req.user, pieceId, dto);
  }

  @Get('purchase-lines/:lineId/reconciliation')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.BARCODE_OPERATOR,
    Role.PURCHASE_OPERATOR,
  )
  reconcileLine(@Param('lineId') lineId: string) {
    return this.barcodeDeptService.reconcilePurchaseLine(lineId);
  }

  @Post('outwards')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.BARCODE_OPERATOR)
  @ApiOperation({ summary: 'Create Barcode Outward dispatch to Branch Unit and Selling Counter' })
  createOutward(
    @Request() req: any,
    @Body() dto: CreateBarcodeOutwardDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (idempotencyKey && !dto.request_key) dto.request_key = idempotencyKey;
    return this.barcodeDeptService.createBarcodeOutward(req.user, dto);
  }

  @Post('outwards/:id/post')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.BARCODE_OPERATOR)
  postOutward(@Request() req: any, @Param('id') id: string) {
    return this.barcodeDeptService.postBarcodeOutward(req.user, id);
  }

  @Get('outwards')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.BARCODE_OPERATOR)
  listOutwards(
    @Query('toBranchId') toBranchId?: string,
    @Query('status') status?: VoucherStatus,
  ) {
    return this.barcodeDeptService.listBarcodeOutwards(toBranchId, status);
  }

  @Get('outwards/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.BARCODE_OPERATOR)
  getOutward(@Param('id') id: string) {
    return this.barcodeDeptService.getBarcodeOutwardById(id);
  }
}
