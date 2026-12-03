import { Controller, Get, Param } from '@nestjs/common';
import { BranchesService } from './branches.service';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Status } from '@prisma/client';

@ApiTags('Public Branches')
@Controller('api/branches')
export class PublicBranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Get()
  @ApiOperation({ summary: 'List all active showroom branches for customer visit/inquiry' })
  @ApiResponse({ status: 200, description: 'List of active store branches' })
  findAll() {
    return this.branchesService.findAll(Status.ACTIVE);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get showroom branch contact and address' })
  @ApiResponse({ status: 200, description: 'Branch details' })
  findOne(@Param('id') id: string) {
    return this.branchesService.findOne(id);
  }
}
