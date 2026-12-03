import {
  IsString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsArray,
  IsBoolean,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role, SpecialPermissionType, Status } from '@prisma/client';
import { IsIndianMobile } from '../../common/utils/phone.util';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Rajesh Sharma' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: 'rajesh.sharma@sara.com' })
  @ValidateIf((_, value) => value !== undefined && value !== null && String(value).trim() !== '')
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+919898011223' })
  @IsOptional()
  @IsString()
  @IsIndianMobile()
  mobile?: string;

  @ApiPropertyOptional({ enum: Role })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({ example: 'EMP-SE-002' })
  @IsOptional()
  @IsString()
  employee_code?: string;

  @ApiPropertyOptional({ enum: Status })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;

  @ApiPropertyOptional({ description: 'Optional new password (min 6 chars)' })
  @IsOptional()
  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  password?: string;

  @ApiPropertyOptional({ description: 'Replace primary branch assignment' })
  @IsOptional()
  @IsString()
  branch_id?: string;

  @ApiPropertyOptional({ type: [String], description: 'Replace active branch assignments' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  branch_ids?: string[];
}

export class UpdateUserStatusDto {
  @IsEnum(Status)
  status!: Status;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsBoolean()
  restore_previous_branches?: boolean;

  @IsOptional()
  @IsString()
  branch_id?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  branch_ids?: string[];
}

export class UserQueryDto {
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @IsString()
  branchId?: string;

  @IsOptional()
  @IsEnum(Status)
  status?: Status;

  @IsOptional()
  @IsString()
  search?: string;
}

export class ToggleSpecialPermissionDto {
  @ApiPropertyOptional({ enum: SpecialPermissionType, default: SpecialPermissionType.SPECIAL_DAY_BILLING })
  @IsOptional()
  @IsEnum(SpecialPermissionType)
  permission_type?: SpecialPermissionType;

  @ApiProperty({ example: true })
  @IsBoolean()
  is_enabled!: boolean;

  @ApiPropertyOptional({ example: 'Akshaya Tritiya festival billing support' })
  @IsOptional()
  @IsString()
  reason?: string;
}
