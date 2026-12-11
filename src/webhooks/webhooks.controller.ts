
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';

import {
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { WebhooksService } from './webhooks.service.js';
import { MockPayWebhookDto } from './dto/mockpay-webhook.dto.js';

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly webhooksService: WebhooksService,
  ) {}

  @Post('mockpay')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Recibir notificaciones de pago de MockPay',
    description:
      'Endpoint público para recibir las notificaciones asíncronas de MockPay.',
  })
  @ApiResponse({
    status: 200,
    description: 'Notificación recibida correctamente',
  })
  @ApiResponse({
    status: 400,
    description: 'Formato de notificación inválido',
  })
  receiveMockPayNotification(
    @Body() dto: MockPayWebhookDto,
  ) {
    return this.webhooksService.receiveMockPayNotification(dto);
  }
}
