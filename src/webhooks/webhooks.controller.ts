
import {
  Body,
  CallHandler,
  Controller,
  ExecutionContext,
  HttpCode,
  HttpException,
  HttpStatus,
  Logger,
  NestInterceptor,
  Post,
  UseInterceptors,
} from '@nestjs/common';

import { catchError, Observable, throwError } from 'rxjs';

import {
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { WebhooksService } from './webhooks.service.js';
import { MockPayWebhookDto } from './dto/mockpay-webhook.dto.js';

type WebhookRequestForLog = {
  method: string;
  originalUrl: string;
  body?: Record<string, unknown>;
};

type WebhookResponseForLog = {
  statusCode: number;
  on(event: 'finish', listener: () => void): unknown;
};

function toLogValue(value: unknown): string {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }

  if (value === null || value === undefined) {
    return 'N/D';
  }

  try {
    return JSON.stringify(value) ?? 'N/D';
  } catch {
    return '[valor no serializable]';
  }
}

class WebhookRequestLoggerInterceptor implements NestInterceptor {
  private readonly logger = new Logger(
    WebhookRequestLoggerInterceptor.name,
  );

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const request =
      context.switchToHttp().getRequest<WebhookRequestForLog>();

    const response =
      context.switchToHttp().getResponse<WebhookResponseForLog>();

    const body = request.body;
    const metadata = body?.['metadata'];

    const orderId =
      metadata &&
      typeof metadata === 'object' &&
      !Array.isArray(metadata) &&
      'order_id' in metadata
        ? toLogValue(metadata.order_id)
        : 'N/D';

    const fields = Object.keys(body ?? {}).join(', ');

    this.logger.log(
      `HTTP WEBHOOK ENTRANTE | ${request.method} ${request.originalUrl} | ` +
      `Evento: ${toLogValue(body?.['event'])} | ` +
      `Transacción: ${toLogValue(body?.['id'])} | ` +
      `Pedido: ${orderId} | Campos: ${fields || '(ninguno)'}`,
    );

    response.on('finish', () => {
      this.logger.log(
        `HTTP WEBHOOK RESPUESTA | Status: ${response.statusCode}`,
      );
    });

    return next.handle().pipe(
      catchError((error: unknown) => {
        const details =
          error instanceof HttpException
            ? JSON.stringify(error.getResponse())
            : error instanceof Error
              ? error.message
              : String(error);

        this.logger.error(`ERROR EN WEBHOOK | ${details}`);

        return throwError(() => error);
      }),
    );
  }
}

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly webhooksService: WebhooksService,
  ) {}

  @Post('mockpay')
  @UseInterceptors(new WebhookRequestLoggerInterceptor())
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
