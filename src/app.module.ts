
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module.js';
import {
  envValidationOptions,
  envValidationSchema,
} from './config/env.validation.js';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CategoriesModule } from './categories/categories.module.js';
import { ProductsModule } from './products/products.module.js';
import { InventoryModule } from './inventory/inventory.module.js';
import { CashSessionsModule } from './cash-sessions/cash-sessions.module.js';
import { SalesModule } from './sales/sales.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CartModule } from './cart/cart.module.js';
import { AddressesModule } from './addresses/addresses.module.js';
import { AddressesService } from './addresses/addresses.service.js';
import { AddressesController } from './addresses/addresses.controller.js';
import { OrdersModule } from './orders/orders.module.js';
import { HealthModule } from './health/health.module.js';
import { WebhooksModule } from './webhooks/webhooks.module.js';
import { MockPayModule } from './mockpay/mockpay.module.js';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validationSchema: envValidationSchema,
      validationOptions: envValidationOptions,
    }),
    PrismaModule,
    CategoriesModule,
    ProductsModule,
    InventoryModule,
    CashSessionsModule,
    SalesModule,
    AuthModule,
    CartModule,
    AddressesModule,
    OrdersModule,
    HealthModule,
    WebhooksModule,
    MockPayModule,
  ],
  controllers: [AppController, AddressesController],
  providers: [AppService, AddressesService],
})
export class AppModule {}
