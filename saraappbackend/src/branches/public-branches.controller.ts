import { Controller, Get, Param, Query } from '@nestjs/common';
import { BranchesService } from './branches.service';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { Status } from '@prisma/client';

@ApiTags('Public Branches')
@Controller('api/branches')
export class PublicBranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Get()
  @ApiOperation({ summary: 'List active showroom branches shown to customers (Show on website & app ticked)' })
  @ApiQuery({ name: 'include_hidden', required: false, description: 'true = also staff-only branches (used by the staff hub)' })
  @ApiResponse({ status: 200, description: 'List of active store branches' })
  findAll(@Query('include_hidden') includeHidden?: string) {
    return this.branchesService.findAll(Status.ACTIVE, { websiteOnly: includeHidden !== 'true' });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get showroom branch contact and address' })
  @ApiResponse({ status: 200, description: 'Branch details' })
  findOne(@Param('id') id: string) {
    return this.branchesService.findOne(id);
  }
}
