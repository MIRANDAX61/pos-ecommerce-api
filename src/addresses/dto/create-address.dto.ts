
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateAddressDto {
  @ApiProperty({
    example: 'Juan Pérez',
    description: 'Nombre de la persona que recibirá el pedido',
    maxLength: 120,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  recipientName: string;

  @ApiProperty({
    example: '70012345',
    description: 'Teléfono de contacto',
    maxLength: 30,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  phone: string;

  @ApiProperty({
    example: 'Av. Beni #2500, Edificio Los Pinos',
    description: 'Dirección física de entrega',
    maxLength: 255,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  addressLine: string;

  @ApiProperty({
    example: 'Santa Cruz de la Sierra',
    maxLength: 100,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city: string;

  @ApiProperty({
    example: 'Santa Cruz',
    maxLength: 100,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  department: string;

  @ApiPropertyOptional({
    example: 'Bolivia',
    default: 'Bolivia',
    maxLength: 80,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  country?: string;

  @ApiPropertyOptional({
    example: 'Casa de dos pisos, portón negro',
    description: 'Referencia para encontrar el domicilio',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reference?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Indica si será la dirección predeterminada',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
