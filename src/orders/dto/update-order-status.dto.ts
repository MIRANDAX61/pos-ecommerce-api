
import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateOrderStatusDto {
  @ApiProperty({
    enum: ['IN_DELIVERY', 'DELIVERED'],
    example: 'IN_DELIVERY',
    description: 'Nuevo estado logístico del pedido',
  })
  @IsIn(['IN_DELIVERY', 'DELIVERED'])
  status: 'IN_DELIVERY' | 'DELIVERED';
}
