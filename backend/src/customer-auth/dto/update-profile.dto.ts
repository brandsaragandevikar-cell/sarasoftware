import {
  IsOptional,
  IsString,
  IsEmail,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  Matches,
  ValidateIf,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MaritalStatus } from '@prisma/client';
import {
  GSTIN_REGEX,
  INVALID_GSTIN_MESSAGE,
  INVALID_PAN_MESSAGE,
  ISO_DATE_ONLY_REGEX,
  PAN_REGEX,
} from '../../common/utils/tax-id.util';

const isNonEmptyInput = (_: unknown, value: unknown): boolean =>
  typeof value === 'string' ? value.trim() !== '' : value !== undefined && value !== null;

export class CustomerProfileFieldsDto {
  @ApiPropertyOptional({ example: 'patron@example.com' })
  @ValidateIf(isNonEmptyInput)
  @IsEmail({}, { message: 'Please enter a valid email address' })
  email?: string;

  @ApiPropertyOptional({ example: 'Vadodara, Gujarat' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 'Alkapuri, Vadodara' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: '390007' })
  @IsOptional()
  @IsString()
  pincode?: string;

  @ApiPropertyOptional({ example: '1992-08-14', description: 'Date of birth (YYYY-MM-DD)' })
  @ValidateIf(isNonEmptyInput)
  @IsString()
  @Matches(ISO_DATE_ONLY_REGEX, { message: 'Date of birth must be in YYYY-MM-DD format' })
  date_of_birth?: string;

  @ApiPropertyOptional({ enum: MaritalStatus, example: MaritalStatus.MARRIED })
  @ValidateIf(isNonEmptyInput)
  @IsEnum(MaritalStatus, { message: 'Marital status must be MARRIED or UNMARRIED' })
  marital_status?: MaritalStatus;

  @ApiPropertyOptional({ example: '2020-11-28', description: 'Anniversary date (YYYY-MM-DD)' })
  @ValidateIf(isNonEmptyInput)
  @IsString()
  @Matches(ISO_DATE_ONLY_REGEX, { message: 'Anniversary date must be in YYYY-MM-DD format' })
  anniversary_date?: string;

  @ApiPropertyOptional({ example: 'ABCDE1234F' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @ValidateIf(isNonEmptyInput)
  @IsString()
  @Matches(PAN_REGEX, { message: INVALID_PAN_MESSAGE })
  pan_number?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  has_gst?: boolean;

  @ApiPropertyOptional({ example: '24ABCDE1234F1Z5' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @ValidateIf(isNonEmptyInput)
  @IsString()
  @Matches(GSTIN_REGEX, { message: INVALID_GSTIN_MESSAGE })
  gst_number?: string;
}

export class CompleteCustomerRegistrationDto extends CustomerProfileFieldsDto {
  @ApiProperty({ example: 'Aarav Desai' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Customer name is required' })
  @MinLength(2, { message: 'Customer name must be at least 2 characters' })
  full_name!: string;
}

export class UpdateCustomerProfileDto extends CustomerProfileFieldsDto {
  @ApiPropertyOptional({ example: 'Aniruddha Kadia' })
  @IsOptional()
  @IsString()
  full_name?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  biometric_enabled?: boolean;

  @ApiPropertyOptional({ description: 'Preferred showroom branch ID' })
  @IsOptional()
  @IsString()
  preferred_branch_id?: string;
}
