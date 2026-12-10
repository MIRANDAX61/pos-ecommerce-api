
import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsUUID,
  Min,
} from 'class-validator';

export class AddCartItemDto {
  @ApiProperty({
    example: 'd4197f5a-947f-431d-870f-4e273440141a',
    description: 'UUID del producto que se agregará al carrito',
  })
  @IsUUID()
  productId: string;

  @ApiProperty({
    example: 2,
    description: 'Cantidad de unidades del producto',
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  quantity: number;
}
