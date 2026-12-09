
import { Module } from '@nestjs/common';

import { CashSessionsController } from './cash-sessions.controller.js';
import { CashSessionsService } from './cash-sessions.service.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  controllers: [CashSessionsController],
  providers: [CashSessionsService],
  exports: [CashSessionsService],
  imports: [AuthModule],
})
export class CashSessionsModule {}
