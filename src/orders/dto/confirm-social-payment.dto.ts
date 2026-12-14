
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class ConfirmSocialPaymentDto {
  @ApiPropertyOptional({
    example: 'TRANSFERENCIA-123456',
    description: 'Referencia o comprobante de la operación',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  reference?: string;
}
