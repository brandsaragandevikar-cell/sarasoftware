import { IsString, IsNotEmpty, IsEnum, IsOptional, IsBoolean } from 'class-validator';
import { Role } from '@prisma/client';

export class AssignEmployeeDto {
  @IsString()
  @IsNotEmpty()
  branch_id: string;

  @IsString()
  @IsNotEmpty()
  employee_id: string;

  @IsEnum(Role)
  role: Role;

  @IsBoolean()
  @IsOptional()
  is_primary?: boolean;
}

export class TransferEmployeeDto {
  @IsString()
  @IsNotEmpty()
  employee_id: string;

  @IsString()
  @IsNotEmpty()
  destination_branch_id: string;

  @IsString()
  @IsOptional()
  effective_date?: string; // ISO date string

  @IsString()
  @IsOptional()
  reason?: string;
}
