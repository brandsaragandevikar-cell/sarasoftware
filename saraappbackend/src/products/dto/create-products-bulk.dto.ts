import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { CreateProductDto } from './create-product.dto';

export const MAX_BULK_PRODUCTS = 100;

export class CreateProductsBulkDto {
  @ApiProperty({ type: () => [CreateProductDto], description: 'One entry for each row of the entry table' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BULK_PRODUCTS, { message: `Only ${MAX_BULK_PRODUCTS} products can be saved together` })
  @ValidateNested({ each: true })
  @Type(() => CreateProductDto)
  products!: CreateProductDto[];
}
