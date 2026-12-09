
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsNumber,
  IsUUID,
  Min,
} from 'class-validator';

export class OpenCashSessionDto {
  @ApiProperty({
    example: 'UUID-DEL-CAJERO',
    description: 'Identificador del usuario que abre la caja',
  })
  @IsUUID()
  openedByUserId: string;

  @ApiProperty({
    example: 200,
    description: 'Efectivo inicial de la caja',
    minimum: 0,
  })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  openingCash: number;
}
