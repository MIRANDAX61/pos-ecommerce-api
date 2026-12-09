
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateSaleItemDto {
  @ApiProperty({
    example: 'd4197f5a-947f-431d-870f-4e273440141a',
    description: 'UUID del producto que se desea vender',
  })
  @IsUUID()
  productId: string;

  @ApiProperty({
    example: 2,
    description: 'Cantidad de unidades que se venderán',
    minimum: 1,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;
}
