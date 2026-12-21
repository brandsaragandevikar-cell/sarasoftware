import { IsString, IsNotEmpty, IsOptional, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RegistrationSource, Status } from '@prisma/client';
import { IsIndianMobile } from '../../common/utils/phone.util';
import { CustomerProfileFieldsDto } from '../../customer-auth/dto/update-profile.dto';

export class CreateCustomerDto extends CustomerProfileFieldsDto {
  @ApiProperty({ example: '+919898045120' })
  @IsString()
  @IsIndianMobile()
  phone!: string;

  @ApiProperty({ example: 'Aarav Desai' })
  @IsString()
  @IsNotEmpty()
  full_name!: string;

  @ApiPropertyOptional({ description: 'Preferred showroom branch ID' })
  @IsOptional()
  @IsString()
  preferred_branch_id?: string;
}

export class UpdateCustomerByAdminDto extends CustomerProfileFieldsDto {
  @IsOptional()
  @IsString()
  full_name?: string;

  @IsOptional()
  @IsString()
  preferred_branch_id?: string;

  @IsOptional()
  @IsEnum(Status)
  status?: Status;
}

export class CustomerQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  branchId?: string;

  @IsOptional()
  @IsEnum(RegistrationSource)
  registrationSource?: RegistrationSource;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  offset?: string;

  /** CMS table: "spent:desc" (column id and direction) */
  @IsOptional()
  @IsString()
  sort?: string;

  /** CMS table: filters as JSON, one filter per column id */
  @IsOptional()
  @IsString()
  filters?: string;
}

export class UpdateCustomerDetailsDto extends CustomerProfileFieldsDto {
  @ApiPropertyOptional({ example: 'Aarav Desai' })
  @IsOptional()
  @IsString()
  full_name?: string;

  @ApiPropertyOptional({ description: 'Preferred showroom branch ID' })
  @IsOptional()
  @IsString()
  preferred_branch_id?: string;
}

export class RequestCustomerDeletionDto {
  @ApiProperty({ example: 'Duplicate record created by mistake during peak billing' })
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class ReviewDeletionRequestDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsEnum(['APPROVE', 'REJECT'])
  action!: 'APPROVE' | 'REJECT';

  @ApiPropertyOptional({ example: 'Verified duplicate record with zero invoices/schemes' })
  @IsOptional()
  @IsString()
  note?: string;
}
