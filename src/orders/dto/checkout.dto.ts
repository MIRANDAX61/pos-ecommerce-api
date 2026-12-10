
import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsUUID,
} from 'class-validator';

export class CheckoutDto {
  @ApiProperty({
    example: 'UUID-DE-LA-DIRECCION',
    description: 'Identificador de la dirección de entrega del cliente',
  })
  @IsUUID()
  @IsNotEmpty()
  addressId: string;
}
