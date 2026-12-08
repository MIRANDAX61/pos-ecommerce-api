
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import {
  envValidationOptions,
  envValidationSchema,
} from './config/env.validation.js';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validationSchema: envValidationSchema,
      validationOptions: envValidationOptions,
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
