
import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class SimulateMockPayDto {
  @ApiProperty({
    enum: ['APPROVED', 'REJECTED'],
    example: 'APPROVED',
    description: 'Resultado simulado de la pasarela MockPay',
  })
  @IsIn(['APPROVED', 'REJECTED'])
  result: 'APPROVED' | 'REJECTED';
}
