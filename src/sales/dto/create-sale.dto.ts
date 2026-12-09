
import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentMethod } from '../../generated/prisma/enums.js';
import { CreateSaleItemDto } from './create-sale-item.dto.js';

export class CreateSaleDto {
  @ApiProperty({
    example: '3e1e8920-c492-40cd-aa3b-83307f8968cb',
    description: 'UUID de la sesión de caja abierta',
  })
  @IsUUID()
  cashSessionId: string;

  @ApiProperty({
    example: '28ab0800-e8b0-4b5f-a2c3-6c535dcd6edd',
    description: 'UUID del cajero que realiza la venta',
  })
  @IsUUID()
  cashierUserId: string;

  @ApiProperty({
    enum: PaymentMethod,
    example: PaymentMethod.CASH,
    description: 'Método de pago utilizado',
  })
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @ApiProperty({
    type: [CreateSaleItemDto],
    description: 'Productos incluidos en la venta',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSaleItemDto)
  items: CreateSaleItemDto[];
}
