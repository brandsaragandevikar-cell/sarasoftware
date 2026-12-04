import { Body, Controller, Get, Headers, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role, VoucherStatus } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreatePurchaseInwardDto, ReverseVoucherDto } from './dto/purchase-inward.dto';
import { PurchaseInwardsService } from './purchase-inwards.service';

@ApiTags('Purchase Department (MAIN)')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api/purchase-inwards')
export class PurchaseInwardsController {
  constructor(private readonly purchaseInwardsService: PurchaseInwardsService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.PURCHASE_OPERATOR)
  @ApiOperation({ summary: 'Create Purchase Inward voucher (Draft or immediate Post to MAIN Purchase)' })
  create(
    @Request() req: any,
    @Body() dto: CreatePurchaseInwardDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (idempotencyKey && !dto.request_key) {
      dto.request_key = idempotencyKey;
    }
    return this.purchaseInwardsService.create(req.user, dto);
  }

  @Get()
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.PURCHASE_OPERATOR,
    Role.BARCODE_OPERATOR,
  )
  @ApiOperation({ summary: 'List Purchase Inward vouchers with Barcode acceptance progress' })
  findAll(@Request() req: any, @Query('status') status?: VoucherStatus) {
    return this.purchaseInwardsService.findAll(req.user, status);
  }

  @Get(':id')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.PURCHASE_OPERATOR,
    Role.BARCODE_OPERATOR,
  )
  @ApiOperation({ summary: 'Get Purchase Inward voucher detail with per-piece acceptance status' })
  findOne(@Request() req: any, @Param('id') id: string) {
    return this.purchaseInwardsService.findOne(req.user, id);
  }

  @Post(':id/post')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.PURCHASE_OPERATOR)
  @ApiOperation({ summary: 'Post a Draft Purchase Inward voucher and generate Piece IDs in MAIN Purchase' })
  postVoucher(
    @Request() req: any,
    @Param('id') id: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.purchaseInwardsService.postVoucher(req.user, id, idempotencyKey);
  }

  @Post(':id/reverse')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER)
  @ApiOperation({ summary: 'Reverse a Purchase Inward voucher (blocked if any piece already moved downstream)' })
  reverseVoucher(@Request() req: any, @Param('id') id: string, @Body() dto: ReverseVoucherDto) {
    return this.purchaseInwardsService.reverseVoucher(req.user, id, dto);
  }
}
