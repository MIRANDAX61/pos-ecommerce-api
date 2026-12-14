
import { Type } from 'class-transformer';

import {
  Allow,
  IsDefined,
  IsIn,
  IsISO8601,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

export class MockPayMetadataDto {
  @IsUUID()
  order_id: string;
}

export class MockPayWebhookDto {
  @IsIn([
    'payment.succeeded',
    'payment.failed',
  ])
  event: 'payment.succeeded' | 'payment.failed';

  @IsUUID()
  id: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount: number;

  @IsString()
  @Length(3, 3)
  @Matches(/^[A-Z]{3}$/)
  currency: string;

  @IsIn(['SUCCEEDED', 'FAILED'])
  status: 'SUCCEEDED' | 'FAILED';

  @IsOptional()
  @IsString()
  failure_reason?: string | null;

  // Campos adicionales enviados por MockPay.
  // No los utilizamos para procesar los pagos.
  @Allow()
  card_brand?: unknown;

  @Allow()
  last4?: unknown;

  @Allow()
  customer_phone?: unknown;

  @Allow()
  customer_address?: unknown;

  @Allow()
  customer_zip?: unknown;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => MockPayMetadataDto)
  metadata: MockPayMetadataDto;

  @IsISO8601()
  created_at: string;
}
