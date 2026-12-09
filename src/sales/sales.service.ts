
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { randomUUID } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service.js';

import {
  CashSessionStatus,
  MovementType,
  SaleStatus,
  UserRole,
} from '../generated/prisma/enums.js';

import { CreateSaleDto } from './dto/create-sale.dto.js';

function toCents(value: string): number {
  const negative = value.startsWith('-');
  const normalized = value.replace('-', '');
  const [whole, fraction = ''] = normalized.split('.');

  const cents =
    Number(whole) * 100 +
    Number((fraction + '00').slice(0, 2));

  return negative ? -cents : cents;
}

function fromCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);

  return `${sign}${Math.floor(absolute / 100)}.${String(
    absolute % 100,
  ).padStart(2, '0')}`;
}

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateSaleDto) {
    // Agrupar productos repetidos para evitar líneas duplicadas.
    const quantities = new Map<string, number>();

    for (const item of dto.items) {
      const currentQuantity = quantities.get(item.productId) ?? 0;
      const newQuantity = currentQuantity + item.quantity;

      if (!Number.isSafeInteger(newQuantity)) {
        throw new BadRequestException('Cantidad de productos inválida');
      }

      quantities.set(item.productId, newQuantity);
    }

    const items = Array.from(quantities, ([productId, quantity]) => ({
      productId,
      quantity,
    }));

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // 1. Verificar que la caja exista y esté abierta.
          const cashSession = await tx.cashSession.findUnique({
            where: { id: dto.cashSessionId },
          });

          if (!cashSession) {
            throw new NotFoundException('Sesión de caja no encontrada');
          }

          if (cashSession.status !== CashSessionStatus.OPEN) {
            throw new ConflictException('La caja no está abierta');
          }

          // 2. Comprobar que la caja pertenezca al usuario autenticado.
          if (cashSession.openedByUserId !== userId) {
            throw new ForbiddenException(
              'No puedes registrar ventas en una caja que no te pertenece',
            );
          }

          // 3. Consultar el usuario autenticado.
          const cashier = await tx.user.findUnique({
            where: { id: userId },
          });

          if (!cashier || !cashier.isActive) {
            throw new NotFoundException('Cajero activo no encontrado');
          }

          if (
            cashier.role !== UserRole.ADMIN &&
            cashier.role !== UserRole.CASHIER
          ) {
            throw new ForbiddenException(
              'El usuario no tiene permisos para registrar ventas',
            );
          }

          // 4. Consultar productos y calcular importes desde la BD.
          const pricedItems: {
            productId: string;
            quantity: number;
            productName: string;
            unitPrice: string;
            unitCost: string;
            stockBefore: number;
            subtotalCents: number;
          }[] = [];

          let totalCents = 0;

          for (const item of items) {
            const product = await tx.product.findUnique({
              where: { id: item.productId },
            });

            if (!product) {
              throw new NotFoundException(
                `Producto ${item.productId} no encontrado`,
              );
            }

            if (!product.isActive) {
              throw new BadRequestException(
                `El producto ${product.name} está inactivo`,
              );
            }

            if (product.stock < item.quantity) {
              throw new BadRequestException(
                `Stock insuficiente para ${product.name}. Disponible: ${product.stock}`,
              );
            }

            const unitPrice = product.salePrice.toString();
            const unitCost = product.purchaseCost.toString();

            const subtotalCents =
              toCents(unitPrice) * item.quantity;

            totalCents += subtotalCents;

            pricedItems.push({
              productId: product.id,
              quantity: item.quantity,
              productName: product.name,
              unitPrice,
              unitCost,
              stockBefore: product.stock,
              subtotalCents,
            });
          }

          // 5. Generar número único de recibo.
          const receiptNumber =
            `POS-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

          // 6. Crear la venta con el usuario autenticado.
          const sale = await tx.sale.create({
            data: {
              cashSessionId: dto.cashSessionId,
              cashierUserId: userId,
              receiptNumber,
              paymentMethod: dto.paymentMethod,
              status: SaleStatus.COMPLETED,
              total: fromCents(totalCents),
            },
          });

          // 7. Descontar stock y registrar cada detalle.
          for (const item of pricedItems) {
            const updateResult = await tx.product.updateMany({
              where: {
                id: item.productId,
                isActive: true,
                AND: [
                  { stock: { gte: item.quantity } },
                  { stock: item.stockBefore },
                ],
              },
              data: {
                stock: {
                  decrement: item.quantity,
                },
              },
            });

            if (updateResult.count !== 1) {
              throw new ConflictException(
                `El stock de ${item.productName} cambió durante la venta. Inténtalo nuevamente.`,
              );
            }

            const stockAfter =
              item.stockBefore - item.quantity;

            // Crear detalle histórico de la venta.
            const saleItem = await tx.saleItem.create({
              data: {
                saleId: sale.id,
                productId: item.productId,
                productName: item.productName,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                unitCost: item.unitCost,
                subtotal: fromCents(item.subtotalCents),
              },
            });

            // Registrar el movimiento de inventario.
            await tx.stockMovement.create({
              data: {
                productId: item.productId,
                performedByUserId: cashier.id,
                saleItemId: saleItem.id,
                movementType: MovementType.POS_SALE,
                quantity: item.quantity,
                stockBefore: item.stockBefore,
                stockAfter,
                reason: `Venta POS ${receiptNumber}`,
              },
            });
          }

          // 8. Devolver la venta completa.
          return tx.sale.findUniqueOrThrow({
            where: { id: sale.id },
            include: {
              cashier: {
                select: {
                  id: true,
                  fullName: true,
                  role: true,
                },
              },
              cashSession: true,
              items: {
                include: {
                  product: true,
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
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'La venta tuvo un conflicto concurrente. Inténtalo nuevamente.',
        );
      }

      throw error;
    }
  }

  async findAll(userId: string, role: UserRole) {
    return this.prisma.sale.findMany({
      where:
        role === UserRole.ADMIN
          ? {}
          : { cashierUserId: userId },
      include: {
        cashier: {
          select: {
            id: true,
            fullName: true,
          },
        },
        items: true,
      },
      orderBy: {
        soldAt: 'desc',
      },
    });
  }

  async findOne(id: string, userId: string, role: UserRole) {
    const sale = await this.prisma.sale.findFirst({
      where: {
        id,
        ...(role === UserRole.ADMIN
          ? {}
          : { cashierUserId: userId }),
      },
      include: {
        cashier: {
          select: {
            id: true,
            fullName: true,
            role: true,
          },
        },
        cashSession: true,
        items: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!sale) {
      throw new NotFoundException('Venta no encontrada');
    }

    return sale;
  }
}
