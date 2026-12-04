import { Controller, Get, Param, Query, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PieceStatus, Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { StockLedgerService } from './stock-ledger.service';

@ApiTags('Stock Ledger & Piece Traceability')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api/stock-ledger')
export class StockLedgerController {
  constructor(private readonly stockLedgerService: StockLedgerService) {}

  @Get('summary')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.PURCHASE_OPERATOR,
    Role.BARCODE_OPERATOR,
    Role.SALES_EXECUTIVE,
    Role.CASHIER,
  )
  @ApiOperation({ summary: 'Get stock summary grouped by piece lifecycle status' })
  getSummary(@Request() req: any, @Query('branchId') branchId?: string) {
    return this.stockLedgerService.getStockSummary(req.user, branchId);
  }

  @Get('pieces')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.PURCHASE_OPERATOR,
    Role.BARCODE_OPERATOR,
    Role.SALES_EXECUTIVE,
    Role.CASHIER,
  )
  @ApiOperation({ summary: 'List live jewellery pieces filtered by status, branch, counter, or barcode' })
  listPieces(
    @Request() req: any,
    @Query('status') status?: PieceStatus,
    @Query('branchId') branchId?: string,
    @Query('counterId') counterId?: string,
    @Query('purchaseInwardId') purchaseInwardId?: string,
    @Query('includeSold') includeSold?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.stockLedgerService.listPieces(req.user, {
      status,
      branchId,
      counterId,
      purchaseInwardId,
      includeSold: includeSold === 'true',
      search,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('pieces/:identifier/history')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.PURCHASE_OPERATOR,
    Role.BARCODE_OPERATOR,
    Role.SALES_EXECUTIVE,
    Role.CASHIER,
  )
  @ApiOperation({ summary: 'Trace full piece lifecycle from purchase inward to invoice by barcode or piece ID' })
  getPieceHistory(@Request() req: any, @Param('identifier') identifier: string) {
    return this.stockLedgerService.getPieceHistory(req.user, identifier);
  }
}
