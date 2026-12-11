
import {
  BadGatewayException,
  Injectable,
  Logger,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import type { EnvVars } from '../config/env.validation.js';

export interface CreatePaymentIntentInput {
  amount: number;
  currency: string;
  orderId: string;
}

export interface CreatePaymentIntentResult {
  transactionId: string;
  checkoutUrl: string;
}


export interface MockPayPaymentDetails {
  id: string;
  amount: number;
  currency: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
  metadata: {
    order_id: string;
  };
  merchantPublicKey: string;
}


function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

@Injectable()
export class MockPayService {
  private readonly logger = new Logger(MockPayService.name);

  private readonly apiUrl =
    'https://api-mock-payment.funvaltech.cloud';

  constructor(
    private readonly configService: ConfigService<EnvVars, true>,
  ) {}

  async createPaymentIntent(
    input: CreatePaymentIntentInput,
  ): Promise<CreatePaymentIntentResult> {
    const secretKey = this.configService.getOrThrow(
      'MOCKPAY_SECRET_KEY',
      { infer: true },
    );

    if (
      !Number.isFinite(input.amount) ||
      input.amount <= 0
    ) {
      throw new BadGatewayException(
        'El importe enviado a MockPay no es válido',
      );
    }

    try {
      const response = await fetch(
        `${this.apiUrl}/api/v1/payments`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            amount: input.amount,
            currency: input.currency,
            metadata: {
              order_id: input.orderId,
            },
          }),
          signal: AbortSignal.timeout(15000),
        },
      );

      const payload: unknown = await response.json();

      if (!response.ok) {
        this.logger.error(
          `MockPay respondió con HTTP ${response.status}`,
        );

        throw new BadGatewayException(
          `MockPay rechazó la solicitud de pago (HTTP ${response.status})`,
        );
      }

      if (!isRecord(payload)) {
        throw new BadGatewayException(
          'MockPay devolvió una respuesta inválida',
        );
      }

      const transactionId = payload['id_transaccion'];
      const checkoutUrl = payload['checkout_url'];

      if (
        typeof transactionId !== 'string' ||
        typeof checkoutUrl !== 'string'
      ) {
        throw new BadGatewayException(
          'La respuesta de MockPay no contiene id_transaccion y checkout_url',
        );
      }

      let parsedCheckoutUrl: URL;

      try {
        parsedCheckoutUrl = new URL(checkoutUrl);
      } catch {
        throw new BadGatewayException(
          'MockPay devolvió una URL de checkout inválida',
        );
      }

      if (
        parsedCheckoutUrl.protocol !== 'https:' &&
        parsedCheckoutUrl.protocol !== 'http:'
      ) {
        throw new BadGatewayException(
          'MockPay devolvió un protocolo de checkout no permitido',
        );
      }

      this.logger.log(
        `Intención de pago creada para el pedido ${input.orderId}`,
      );

      return {
        transactionId,
        checkoutUrl,
      };
    } catch (error: unknown) {
      if (error instanceof BadGatewayException) {
        throw error;
      }

      this.logger.error(
        'No fue posible comunicarse con MockPay',
      );

      throw new BadGatewayException(
        'No se pudo establecer comunicación con la pasarela MockPay',
      );
    }
    
  }


  async getPayment(
    transactionId: string,
  ): Promise<MockPayPaymentDetails> {
    const publicKey = this.configService.getOrThrow(
      'MOCKPAY_PUBLIC_KEY',
      { infer: true },
    );

    try {
      const response = await fetch(
        `${this.apiUrl}/api/v1/payments/${encodeURIComponent(transactionId)}`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(15000),
        },
      );

      if (!response.ok) {
        throw new BadGatewayException(
          `No se pudo consultar la transacción en MockPay (HTTP ${response.status})`,
        );
      }

      const payload: unknown = await response.json();

      if (
        !isRecord(payload) ||
        typeof payload['id'] !== 'string' ||
        typeof payload['amount'] !== 'number' ||
        typeof payload['currency'] !== 'string' ||
        !['PENDING', 'SUCCEEDED', 'FAILED'].includes(
          String(payload['status']),
        ) ||
        !isRecord(payload['metadata']) ||
        typeof payload['metadata']['order_id'] !== 'string' ||
        typeof payload['merchantPublicKey'] !== 'string'
      ) {
        throw new BadGatewayException(
          'MockPay devolvió datos de transacción incompletos o inválidos',
        );
      }

      const payment: MockPayPaymentDetails = {
        id: payload['id'],
        amount: payload['amount'],
        currency: payload['currency'],
        status: payload['status'] as MockPayPaymentDetails['status'],
        metadata: {
          order_id: payload['metadata']['order_id'],
        },
        merchantPublicKey: payload['merchantPublicKey'],
      };

      // Comprobar que la transacción pertenece a nuestro comercio.
      if (payment.merchantPublicKey !== publicKey) {
        throw new BadGatewayException(
          'La transacción no pertenece a nuestro comercio MockPay',
        );
      }

      if (payment.id !== transactionId) {
        throw new BadGatewayException(
          'El identificador de transacción no coincide',
        );
      }

      return payment;
    } catch (error: unknown) {
      if (error instanceof BadGatewayException) {
        throw error;
      }

      this.logger.error(
        'Error consultando la transacción en MockPay',
      );

      throw new BadGatewayException(
        'No fue posible verificar la transacción con MockPay',
      );
    }
  }

}
