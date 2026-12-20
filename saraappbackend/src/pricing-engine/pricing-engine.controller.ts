import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthenticatedUser } from '../common/interfaces/jwt.interface';
import {
  PreviewLinePricingDto,
  PreviewProductPricingDto,
  RecalculateCatalogDto,
} from './dto/pricing-preview.dto';
import { PricingEngineService } from './pricing-engine.service';

interface RequestWithUser {
  user: AuthenticatedUser;
}

@ApiTags('Unified Pricing Engine')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api/pricing')
export class PricingEngineController {
  constructor(private readonly pricingEngine: PricingEngineService) {}

  @Get('config')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.PRICE_MANAGER,
    Role.PRODUCT_MANAGER,
    Role.PURCHASE_OPERATOR,
    Role.BARCODE_OPERATOR,
    Role.SALES_EXECUTIVE,
    Role.CASHIER,
  )
  @ApiOperation({ summary: 'Get active rates snapshot and effective branch BillingConfig' })
  async getPricingConfig(@Query('branchId') branchId?: string) {
    const [snapshot, billingConfig] = await Promise.all([
      this.pricingEngine.getRatesSnapshot(),
      this.pricingEngine.getBranchBillingConfig(branchId),
    ]);
    return {
      rates: snapshot.rates,
      billingConfig,
    };
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.SALES_EXECUTIVE,
    Role.CASHIER,
  )
  @ApiOperation({ summary: 'Preview unified line-item / invoice / quotation pricing breakup' })
  @ApiResponse({ status: 200, description: 'Unified itemized price breakup with GST and rounding' })
  async previewLineItems(
    @Body() dto: PreviewLinePricingDto,
    @Request() req: RequestWithUser,
  ) {
    return this.pricingEngine.previewLineItemsWithPieces(dto.items, {
      branchId: dto.branch_id,
      overallDiscountPercent: dto.discount_percent,
      actorRole: req.user?.role,
      pendingInvoiceId: dto.pending_invoice_id,
    });
  }

  @Post('product-preview')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRODUCT_MANAGER, Role.PRICE_MANAGER, Role.MANAGER, Role.SUPERVISOR, Role.BARCODE_OPERATOR)
  @ApiOperation({ summary: 'Preview catalog product component pricing before saving' })
  async previewProductComponents(@Body() dto: PreviewProductPricingDto) {
    return this.pricingEngine.previewProductComponents(dto);
  }

  @Get('pieces/:pieceId')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.BARCODE_OPERATOR,
    Role.SALES_EXECUTIVE,
    Role.CASHIER,
  )
  @ApiOperation({ summary: 'Get live calculated price breakup for a tagged JewelleryPiece' })
  async getPiecePriceBreakup(
    @Param('pieceId') pieceId: string,
    @Query('branchId') branchId: string | undefined,
    @Request() req: RequestWithUser,
  ) {
    return this.pricingEngine.calculatePiecePriceBreakup(pieceId, {
      branchId,
      actorRole: req.user?.role,
    });
  }

  @Post('recalculate')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
  @ApiOperation({ summary: 'Refresh active rate cache and recalculate affected catalog product prices' })
  async recalculateCatalog(@Body() dto: RecalculateCatalogDto) {
    if (dto.force_refresh) {
      this.pricingEngine.invalidateCache();
    }
    return this.pricingEngine.recalculateAffectedProducts(dto.material, dto.purity);
  }
}
