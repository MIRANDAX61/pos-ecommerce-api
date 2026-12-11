
import { Type } from 'class-transformer';

import {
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

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => MockPayMetadataDto)
  metadata: MockPayMetadataDto;

  @IsISO8601()
  created_at: string;
}
