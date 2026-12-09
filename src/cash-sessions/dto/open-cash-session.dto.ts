
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsNumber,
  Min,
} from 'class-validator';

export class OpenCashSessionDto {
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
