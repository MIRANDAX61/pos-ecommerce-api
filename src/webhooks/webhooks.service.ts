
import {
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';

import { MockPayService } from '../mockpay/mockpay.service.js';
import { OrdersService } from '../orders/orders.service.js';

import { MockPayWebhookDto } from './dto/mockpay-webhook.dto.js';

function toCents(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100);
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly mockPayService: MockPayService,
    private readonly ordersService: OrdersService,
  ) {}

  async receiveMockPayNotification(dto: MockPayWebhookDto) {
    this.logger.log(
      `WEBHOOK RECIBIDO | Evento: ${dto.event} | Transacción: ${dto.id} | Pedido: ${dto.metadata.order_id}`,
    );
    // 1. Determinar qué estado debería tener la transacción.
    const expectedStatus =
      dto.event === 'payment.succeeded'
        ? 'SUCCEEDED'
        : 'FAILED';

    if (dto.status !== expectedStatus) {
      throw new ConflictException(
        'El evento y el estado de la notificación no coinciden',
      );
    }

    // 2. Consultar la transacción directamente a MockPay.
    // No confiamos únicamente en el JSON recibido.
    const verifiedPayment =
      await this.mockPayService.getPayment(dto.id);

    // 3. Comprobar que el estado real coincide con el webhook.
    if (verifiedPayment.status !== expectedStatus) {
      throw new ConflictException(
        'El estado real de MockPay no coincide con la notificación',
      );
    }

    // 4. Comprobar que el pedido y la transacción coincidan.
    if (
      verifiedPayment.metadata.order_id !== dto.metadata.order_id
    ) {
      throw new ConflictException(
        'El pedido de la notificación no coincide con MockPay',
      );
    }

    // 5. Comprobar el importe.
    if (
      toCents(verifiedPayment.amount) !== toCents(dto.amount)
    ) {
      throw new ConflictException(
        'El importe de la notificación no coincide con MockPay',
      );
    }

    // 6. Comprobar la moneda.
    if (verifiedPayment.currency !== dto.currency) {
      throw new ConflictException(
        'La moneda de la notificación no coincide con MockPay',
      );
    }

    if (verifiedPayment.currency !== 'BOB') {
      throw new ConflictException(
        'La transacción no utiliza la moneda BOB',
      );
    }

    // 7. Procesar el pago mediante la transacción de OrdersService.
    const result =
      await this.ordersService.processMockPayWebhook(
        verifiedPayment,
        dto.event,
      );

    this.logger.log(
      `Webhook MockPay procesado: ${dto.event} | Pedido: ${dto.metadata.order_id}`,
    );

    return {
      received: true,
      ...result,
    };
  }
}
