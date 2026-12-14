import { IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Status } from '@prisma/client';

export class CreateBranchDto {
  @ApiPropertyOptional({ example: 'WAG' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty({ example: 'Gandevikar Jewellers - Flagship Store' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'M.G. Road, Heritage Market' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: 'Vadodara' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: '+91 9876543210' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ enum: Status, default: Status.ACTIVE })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;

  /* ---------- Public website details (optional) ---------- */

  @ApiPropertyOptional({ example: 'alkapuri-vadodara', description: 'Web address of the branch page (/stores/<slug>)' })
  @Transform(blankToNull)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'slug may contain lowercase letters, numbers and dashes only' })
  @MaxLength(80)
  slug?: string | null;

  @ApiPropertyOptional({ example: '919913387779', description: 'WhatsApp number with country code' })
  @Transform(blankToNull)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^\d{10,15}$/, { message: 'whatsapp must be digits with country code, e.g. 919913387779' })
  whatsapp?: string | null;

  @ApiPropertyOptional({ example: 'alkapuri@saragandevikaronline.com' })
  @Transform(blankToNull)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: 'email must be a valid email address' })
  email?: string | null;

  @ApiPropertyOptional({ example: 'Mon–Sat 11:00 AM – 8:00 PM\nSunday closed' })
  @Transform(blankToNull)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  opening_hours?: string | null;

  @ApiPropertyOptional({ example: 'https://maps.app.goo.gl/...' })
  @Transform(blankToNull)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^https:\/\/[^\s<>"']+$/i, { message: 'map_url must start with https://' })
  @MaxLength(500)
  map_url?: string | null;

  @ApiPropertyOptional({ example: 22.3106 })
  @Transform(blankToNull)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ApiPropertyOptional({ example: 73.1700 })
  @Transform(blankToNull)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @ApiPropertyOptional({ example: '/uploads/website/alkapuri.webp' })
  @Transform(blankToNull)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^(\/(?!\/)|https?:\/\/)[^\s<>"']*$/i, { message: 'image_url must start with "/" or "https://"' })
  @MaxLength(500)
  image_url?: string | null;

  @ApiPropertyOptional({ description: 'Show this branch to customers on the website and app (false = staff/CMS only)', default: true })
  @IsOptional()
  @IsBoolean()
  show_on_website?: boolean;

  @ApiPropertyOptional({ description: 'Short description shown on the branch web page' })
  @Transform(blankToNull)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  website_description?: string | null;
}

function blankToNull({ value }: { value: unknown }) {
  return typeof value === 'string' ? (value.trim() === '' ? null : value.trim()) : value;
}
