
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

import {
  CashSessionStatus,
  PaymentMethod,
  SaleStatus,
  UserRole,
} from '../generated/prisma/enums.js';

import { OpenCashSessionDto } from './dto/open-cash-session.dto.js';
import { CloseCashSessionDto } from './dto/close-cash-session.dto.js';

// Convertimos importes a centavos para evitar errores de precisión.
function toCents(value: string | number | null): number {
  const raw = typeof value === 'number' ? value.toFixed(2) : (value ?? '0');
  const negative = raw.startsWith('-');
  const normalized = raw.replace('-', '');
  const [whole, fraction = ''] = normalized.split('.');

  const cents =
    Number(whole) * 100 +
    Number((fraction + '00').slice(0, 2));

  return negative ? -cents : cents;
}

function fromCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  const whole = Math.floor(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, '0');

  return `${sign}${whole}.${fraction}`;
}

@Injectable()
export class CashSessionsService {
  constructor(private readonly prisma: PrismaService) {}

  private async validateStaff(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Usuario activo no encontrado');
    }

    if (
      user.role !== UserRole.ADMIN &&
      user.role !== UserRole.CASHIER
    ) {
      throw new ForbiddenException(
        'Solo administradores y cajeros pueden gestionar cajas',
      );
    }

    return user;
  }

  private handleTransactionError(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2034'
    ) {
      throw new ConflictException(
        'La operación tuvo un conflicto concurrente. Inténtalo nuevamente.',
      );
    }

    throw error;
  }

  async open(userId: string, dto: OpenCashSessionDto) {
    await this.validateStaff(userId);

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const existingSession = await tx.cashSession.findFirst({
            where: {
              openedByUserId: userId,
              status: CashSessionStatus.OPEN,
            },
          });

          if (existingSession) {
            throw new ConflictException(
              'Este usuario ya tiene una sesión de caja abierta',
            );
          }

          return tx.cashSession.create({
            data: {
              openedByUserId: userId,
              openingCash: fromCents(toCents(dto.openingCash)),
            },
            include: {
              openedBy: {
                select: {
                  id: true,
                  fullName: true,
                  role: true,
                },
              },
            },
          });
        },
        {
          isolationLevel: 'Serializable',
        },
      );
    } catch (error: unknown) {
      this.handleTransactionError(error);
    }
  }

  async findOpenByCashier(userId: string) {
    const session = await this.prisma.cashSession.findFirst({
      where: {
        openedByUserId: userId,
        status: CashSessionStatus.OPEN,
      },
      include: {
        openedBy: {
          select: {
            id: true,
            fullName: true,
            role: true,
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException(
        'No tienes una sesión de caja abierta',
      );
    }

    return session;
  }

  async findOne(id: string, userId: string) {
    const session = await this.prisma.cashSession.findFirst({
      where: {
        id,
        openedByUserId: userId,
      },
      include: {
        openedBy: {
          select: {
            id: true,
            fullName: true,
            role: true,
          },
        },
        closedBy: {
          select: {
            id: true,
            fullName: true,
            role: true,
          },
        },
        sales: true,
      },
    });

    if (!session) {
      throw new NotFoundException(
        'Sesión de caja no encontrada',
      );
    }

    return session;
  }

  async close(
    id: string,
    userId: string,
    dto: CloseCashSessionDto,
  ) {
    await this.validateStaff(userId);

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // 1. Buscar la sesión
          const session = await tx.cashSession.findUnique({
            where: { id },
          });

          if (!session) {
            throw new NotFoundException(
              'Sesión de caja no encontrada',
            );
          }

          // 2. Comprobar que pertenece al usuario autenticado
          if (session.openedByUserId !== userId) {
            throw new ForbiddenException(
              'No puedes cerrar una sesión de caja que no te pertenece',
            );
          }

          if (session.status !== CashSessionStatus.OPEN) {
            throw new ConflictException(
              'Esta sesión de caja ya está cerrada',
            );
          }

          // 3. Sumar exclusivamente las ventas completadas en efectivo
          const sales = await tx.sale.aggregate({
            where: {
              cashSessionId: id,
              status: SaleStatus.COMPLETED,
              paymentMethod: PaymentMethod.CASH,
            },
            _sum: {
              total: true,
            },
          });

          // 4. Calcular la conciliación en centavos
          const openingCents = toCents(
            session.openingCash.toString(),
          );

          const salesCents = toCents(
            sales._sum.total?.toString() ?? '0',
          );

          const countedCents = toCents(dto.countedCash);

          const expectedCents = openingCents + salesCents;
          const differenceCents = countedCents - expectedCents;

          // 5. Cerrar la caja vinculándola al usuario autenticado
          const updateResult = await tx.cashSession.updateMany({
            where: {
              id,
              openedByUserId: userId,
              status: CashSessionStatus.OPEN,
            },
            data: {
              closedByUserId: userId,
              expectedCash: fromCents(expectedCents),
              countedCash: fromCents(countedCents),
              difference: fromCents(differenceCents),
              status: CashSessionStatus.CLOSED,
              closedAt: new Date(),
            },
          });

          if (updateResult.count !== 1) {
            throw new ConflictException(
              'La sesión de caja ya fue modificada',
            );
          }

          return tx.cashSession.findUniqueOrThrow({
            where: { id },
            include: {
              openedBy: {
                select: {
                  id: true,
                  fullName: true,
                  role: true,
                },
              },
              closedBy: {
                select: {
                  id: true,
                  fullName: true,
                  role: true,
                },
              },
            },
          });
        },
        {
          isolationLevel: 'Serializable',
        },
      );
    } catch (error: unknown) {
      this.handleTransactionError(error);
    }
  }
}
