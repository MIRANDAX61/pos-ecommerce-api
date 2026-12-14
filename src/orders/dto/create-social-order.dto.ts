
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
  
} from 'class-validator';

export class CreateSocialOrderItemDto {
  @ApiProperty({
    example: 'UUID-DEL-PRODUCTO',
    description: 'Identificador del producto',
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

export class CreateSocialOrderDto {
  @ApiProperty({
    example: 'Juan Pérez',
    description: 'Nombre del cliente',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  customerName: string;

  @ApiProperty({
    example: '70012345',
    description: 'Teléfono de contacto del cliente',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  customerPhone: string;

  @ApiProperty({
    example: 'Av. Beni #2500, Edificio Los Pinos',
    description: 'Dirección de entrega',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  deliveryAddress: string;

  @ApiPropertyOptional({
    example: 'Casa de dos pisos, portón negro',
    description: 'Referencia para encontrar el domicilio',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  deliveryReference?: string;

  @ApiPropertyOptional({
    example: 'UUID-DEL-USUARIO',
    description: 'ID de usuario registrado, si el cliente tiene una cuenta',
  })
  @IsOptional()
  @IsUUID()
  customerUserId?: string;

  @ApiProperty({
    enum: ['CASH', 'BANK_TRANSFER', 'QR'],
    example: 'QR',
    description: 'Método de pago acordado con el cliente',
  })
  @IsIn(['CASH', 'BANK_TRANSFER', 'QR'])
  paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'QR';

  @ApiProperty({
    type: [CreateSocialOrderItemDto],
    description: 'Productos incluidos en el pedido',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CreateSocialOrderItemDto)
  items: CreateSocialOrderItemDto[];
}
