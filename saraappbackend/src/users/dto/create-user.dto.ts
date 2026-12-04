import {
  IsString,
  IsNotEmpty,
  IsEmail,
  IsEnum,
  IsOptional,
  IsArray,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role, Status } from '@prisma/client';
import { IsIndianMobile } from '../../common/utils/phone.util';

export class CreateUserDto {
  @ApiProperty({ example: 'Rajesh Sharma' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 'rajesh.sharma@sara.com', description: 'Optional email address' })
  @ValidateIf((_, value) => value !== undefined && value !== null && String(value).trim() !== '')
  @IsEmail()
  email?: string;

  @ApiProperty({ example: '+919898011223' })
  @IsString()
  @IsIndianMobile()
  mobile!: string;

  @ApiPropertyOptional({ example: 'Staff@123', description: 'Required for staff/admin roles (min 6 chars)' })
  @IsOptional()
  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  password?: string;

  @ApiProperty({ enum: Role, example: Role.SALES_EXECUTIVE })
  @IsEnum(Role)
  role!: Role;

  @ApiPropertyOptional({ example: 'EMP-SE-002' })
  @IsOptional()
  @IsString()
  employee_code?: string;

  @ApiPropertyOptional({ description: 'Primary showroom branch ID' })
  @IsOptional()
  @IsString()
  branch_id?: string;

  @ApiPropertyOptional({ type: [String], description: 'Multiple branch IDs (primarily for Managers)' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  branch_ids?: string[];

  @ApiPropertyOptional({ enum: Status, default: Status.ACTIVE })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;

  @ApiPropertyOptional({ description: 'Optional city (used when creating Customer)' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ description: 'Optional address (used when creating Customer)' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ description: 'Optional pincode (used when creating Customer)' })
  @IsOptional()
  @IsString()
  pincode?: string;
}
