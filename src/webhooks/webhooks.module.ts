
import { Module } from '@nestjs/common';

import { MockPayModule } from '../mockpay/mockpay.module.js';
import { OrdersModule } from '../orders/orders.module.js';

import { WebhooksController } from './webhooks.controller.js';
import { WebhooksService } from './webhooks.service.js';

@Module({
  imports: [
    MockPayModule,
    OrdersModule,
  ],
  controllers: [WebhooksController],
  providers: [WebhooksService],
})
export class WebhooksModule {}
