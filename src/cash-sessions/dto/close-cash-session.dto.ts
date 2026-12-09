
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsNumber,
  IsUUID,
  Min,
} from 'class-validator';

export class CloseCashSessionDto {
  @ApiProperty({
    example: 'UUID-DEL-CAJERO',
    description: 'Usuario que realiza el cierre',
  })
  @IsUUID()
  closedByUserId: string;

  @ApiProperty({
    example: 650,
    description: 'Efectivo contado físicamente al cerrar',
    minimum: 0,
  })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  countedCash: number;
}
