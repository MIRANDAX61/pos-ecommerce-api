
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

import { MovementType } from '../../generated/prisma/enums.js';

export class CreateStockMovementDto {
  @ApiProperty({
    example: 'd4197f5a-947f-431d-870f-4e273440141a',
    description: 'Identificador UUID del producto',
  })
  @IsUUID()
  productId: string;

  @ApiProperty({
    enum: [
        MovementType.PURCHASE,
        MovementType.ADJUSTMENT_IN,
        MovementType.ADJUSTMENT_OUT,
    ],
    example: MovementType.PURCHASE,
  })
  @IsIn([
    MovementType.PURCHASE,
    MovementType.ADJUSTMENT_IN,
    MovementType.ADJUSTMENT_OUT,
  ])
   movementType: MovementType;

  @ApiProperty({
    example: 20,
    description: 'Cantidad de unidades del movimiento',
    minimum: 1,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional({
    example: 'Ingreso de mercancía por compra a proveedor',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  reason?: string;
}
