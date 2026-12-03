import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateProductDto } from './create-product.dto';

export class UpdateProductDto extends PartialType(CreateProductDto) {
  @ApiPropertyOptional({ description: 'Publish product ACTIVE and mark linked barcoded pieces ready for dispatch' })
  @IsOptional()
  @IsBoolean()
  publish_for_dispatch?: boolean;

  @ApiPropertyOptional({ description: 'Apply category, collection, images, and recommendations to sibling pieces from the same purchase line' })
  @IsOptional()
  @IsBoolean()
  apply_to_sibling_pieces?: boolean;
}
