
import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  Min,
} from 'class-validator';

export class UpdateCartItemDto {
  @ApiProperty({
    example: 3,
    description: 'Nueva cantidad del producto en el carrito',
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  quantity: number;
}
