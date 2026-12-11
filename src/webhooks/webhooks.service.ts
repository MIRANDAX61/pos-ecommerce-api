
import { Injectable, Logger } from '@nestjs/common';
import { MockPayWebhookDto } from './dto/mockpay-webhook.dto.js';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  async receiveMockPayNotification(dto: MockPayWebhookDto) {
    this.logger.log(
      `Notificación MockPay recibida: ${dto.event} | Transaction: ${dto.id} | Order: ${dto.metadata.order_id}`,
    );

    // Por ahora solamente recibimos la notificación.
    // La actualización de pagos e inventario se implementará
    // después de verificar la autenticidad del webhook.

    return {
      received: true,
      event: dto.event,
      transactionId: dto.id,
      orderId: dto.metadata.order_id,
      message: 'Notificación recibida correctamente',
    };
  }
}
