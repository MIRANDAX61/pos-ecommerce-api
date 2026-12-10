
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { randomUUID } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service.js';

import {
  CartStatus,
  MovementType,
  OrderSource,
  OrderStatus,
  PaymentStatus, 
  UserRole,
} from '../generated/prisma/enums.js';

import { CheckoutDto } from './dto/checkout.dto.js';

import { SimulateMockPayDto } from './dto/simulate-mockpay.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
type OrderRole = UserRole;
// Convertir importes a centavos para evitar errores de precisión.
function toCents(value: string): number {
  const [whole, fraction = ''] = value.split('.');

  return (
    Number(whole) * 100 +
    Number((fraction + '00').slice(0, 2))
  );
}

function fromCents(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, '0');

  return `${whole}.${fraction}`;
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async createCheckout(userId: string, dto: CheckoutDto) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // 1. Verificar que la dirección pertenezca al cliente.
          const address = await tx.address.findFirst({
            where: {
              id: dto.addressId,
              userId,
            },
          });

          if (!address) {
            throw new NotFoundException(
              'Dirección de entrega no encontrada',
            );
          }

          // 2. Buscar el carrito activo con sus productos.
          const cart = await tx.cart.findFirst({
            where: {
              userId,
              status: CartStatus.ACTIVE,
            },
            include: {
              items: {
                include: {
                  product: true,
                },
              },
            },
          });

          if (!cart) {
            throw new NotFoundException(
              'No tienes un carrito activo',
            );
          }

          if (cart.items.length === 0) {
            throw new BadRequestException(
              'No puedes realizar una compra con el carrito vacío',
            );
          }

          // 3. Validar productos y calcular el total desde la BD.
          const orderItems: {
            productId: string;
            productName: string;
            quantity: number;
            unitPrice: string;
            unitCost: string;
            subtotal: string;
          }[] = [];

          let totalCents = 0;

          for (const item of cart.items) {
            const product = item.product;

            if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
              throw new BadRequestException(
                `Cantidad inválida para ${product.name}`,
              );
            }

            if (!product.isActive) {
              throw new BadRequestException(
                `El producto ${product.name} ya no está disponible`,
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

            if (!Number.isSafeInteger(totalCents)) {
              throw new BadRequestException(
                'El total de la compra es demasiado grande',
              );
            }

            orderItems.push({
              productId: product.id,
              productName: product.name,
              quantity: item.quantity,
              unitPrice,
              unitCost,
              subtotal: fromCents(subtotalCents),
            });
          }

          // 4. Evitar que el mismo carrito genere varios pedidos.
          const cartUpdate = await tx.cart.updateMany({
            where: {
              id: cart.id,
              userId,
              status: CartStatus.ACTIVE,
            },
            data: {
              status: CartStatus.CHECKED_OUT,
            },
          });

          if (cartUpdate.count !== 1) {
            throw new ConflictException(
              'El carrito ya fue utilizado o modificado',
            );
          }

          // 5. Generar un número único de pedido.
          const orderNumber =
            `WEB-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

          // 6. Crear pedido, detalles, historial y pago pendiente.
          const order = await tx.order.create({
            data: {
              orderNumber,
              customerUserId: userId,
              addressId: address.id,
              cartId: cart.id,

              source: OrderSource.WEB,
              status: OrderStatus.PENDING,

              customerName: address.recipientName,
              customerPhone: address.phone,
              deliveryAddress: address.addressLine,
              deliveryReference: address.reference,

              // El envío no está incluido.
              total: fromCents(totalCents),

              items: {
                create: orderItems,
              },

              payment: {
                create: {
                  provider: 'MOCKPAY',
                  amount: fromCents(totalCents),
                  status: PaymentStatus.PENDING,
                },
              },

              statusHistory: {
                create: {
                  changedByUserId: userId,
                  previousStatus: null,
                  newStatus: OrderStatus.PENDING,
                  note: 'Pedido creado mediante checkout web',
                },
              },
            },

            include: {
              customer: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
              address: true,
              items: true,
              payment: true,
              statusHistory: {
                orderBy: {
                  changedAt: 'asc',
                },
              },
            },
          });

          return order;
        },
        {
          isolationLevel: 'Serializable',
        },
      );
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error
      ) {
        if (error.code === 'P2034') {
          throw new ConflictException(
            'La compra tuvo un conflicto concurrente. Inténtalo nuevamente.',
          );
        }

        if (error.code === 'P2002') {
          throw new ConflictException(
            'Este carrito ya fue procesado en un pedido',
          );
        }
      }

      throw error;
    }
  }


  async simulateMockPay(
    orderId: string,
    adminUserId: string,
    dto: SimulateMockPayDto,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // 1. Buscar el pedido, sus productos y su pago.
          const order = await tx.order.findUnique({
            where: { id: orderId },
            include: {
              payment: true,
              items: true,
            },
          });

          if (!order) {
            throw new NotFoundException('Pedido no encontrado');
          }

          if (!order.payment) {
            throw new NotFoundException(
              'No se encontró el pago asociado al pedido',
            );
          }

          // 2. Evitar procesar dos veces el mismo pedido.
          if (
            order.status !== OrderStatus.PENDING ||
            order.payment.status !== PaymentStatus.PENDING
          ) {
            throw new ConflictException(
              'Este pedido ya tiene un pago procesado',
            );
          }

          // 3. Verificar que el importe del pago coincida con el pedido.
          if (
            toCents(order.total.toString()) !==
            toCents(order.payment.amount.toString())
          ) {
            throw new ConflictException(
              'El importe del pago no coincide con el total del pedido',
            );
          }

          if (order.items.length === 0) {
            throw new BadRequestException(
              'El pedido no contiene productos',
            );
          }

          const providerReference =
            `MOCKPAY-${randomUUID().toUpperCase()}`;

          const approved = dto.result === 'APPROVED';

          // 4. Si MockPay rechaza el pago, cancelar el pedido.
          if (!approved) {
            const paymentUpdate = await tx.payment.updateMany({
              where: {
                id: order.payment.id,
                status: PaymentStatus.PENDING,
              },
              data: {
                status: PaymentStatus.REJECTED,
                providerReference,
              },
            });

            if (paymentUpdate.count !== 1) {
              throw new ConflictException(
                'El pago ya fue procesado',
              );
            }

            const orderUpdate = await tx.order.updateMany({
              where: {
                id: orderId,
                status: OrderStatus.PENDING,
              },
              data: {
                status: OrderStatus.CANCELLED,
              },
            });

            if (orderUpdate.count !== 1) {
              throw new ConflictException(
                'El pedido ya fue modificado',
              );
            }

            await tx.orderStatusHistory.create({
              data: {
                orderId,
                changedByUserId: adminUserId,
                previousStatus: OrderStatus.PENDING,
                newStatus: OrderStatus.CANCELLED,
                note: 'Pago rechazado por la simulación de MockPay',
              },
            });
          }

          // 5. Si se aprueba, validar y descontar el inventario.
          if (approved) {
            for (const item of order.items) {
              const product = await tx.product.findUnique({
                where: {
                  id: item.productId,
                },
              });

              if (!product) {
                throw new NotFoundException(
                  `Producto ${item.productName} no encontrado`,
                );
              }

              if (!product.isActive) {
                throw new ConflictException(
                  `El producto ${product.name} ya no está disponible`,
                );
              }

              if (product.stock < item.quantity) {
                throw new ConflictException(
                  `Stock insuficiente para ${product.name}. Disponible: ${product.stock}`,
                );
              }

              // Actualización condicional para prevenir ventas simultáneas.
              const stockUpdate = await tx.product.updateMany({
                where: {
                  id: product.id,
                  isActive: true,
                  stock: {
                    gte: item.quantity,
                  },
                  AND: [
                    {
                      stock: product.stock,
                    },
                  ],
                },
                data: {
                  stock: {
                    decrement: item.quantity,
                  },
                },
              });

              if (stockUpdate.count !== 1) {
                throw new ConflictException(
                  `El stock de ${product.name} cambió durante el pago`,
                );
              }

              const stockAfter =
                product.stock - item.quantity;

              // Registrar el movimiento de inventario.
              await tx.stockMovement.create({
                data: {
                  productId: product.id,
                  performedByUserId: adminUserId,
                  orderItemId: item.id,
                  movementType: MovementType.ONLINE_ORDER,
                  quantity: item.quantity,
                  stockBefore: product.stock,
                  stockAfter,
                  reason: `Pedido web ${order.orderNumber} pagado mediante MockPay`,
                },
              });
            }

            // 6. Confirmar el pago.
            const paymentUpdate = await tx.payment.updateMany({
              where: {
                id: order.payment.id,
                status: PaymentStatus.PENDING,
              },
              data: {
                status: PaymentStatus.APPROVED,
                providerReference,
                paidAt: new Date(),
              },
            });

            if (paymentUpdate.count !== 1) {
              throw new ConflictException(
                'El pago ya fue procesado',
              );
            }

            // 7. Cambiar el pedido a PAGADO.
            const orderUpdate = await tx.order.updateMany({
              where: {
                id: orderId,
                status: OrderStatus.PENDING,
              },
              data: {
                status: OrderStatus.PAID,
              },
            });

            if (orderUpdate.count !== 1) {
              throw new ConflictException(
                'El pedido ya fue modificado',
              );
            }

            // 8. Registrar el cambio de estado.
            await tx.orderStatusHistory.create({
              data: {
                orderId,
                changedByUserId: adminUserId,
                previousStatus: OrderStatus.PENDING,
                newStatus: OrderStatus.PAID,
                note: 'Pago aprobado mediante la simulación de MockPay',
              },
            });
          }

          // 9. Devolver el pedido actualizado.
          return tx.order.findUniqueOrThrow({
            where: { id: orderId },
            include: {
              customer: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
              address: true,
              items: {
                include: {
                  product: true,
                },
              },
              payment: true,
              statusHistory: {
                orderBy: {
                  changedAt: 'asc',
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
        'code' in error
      ) {
        if (error.code === 'P2034') {
          throw new ConflictException(
            'El pago tuvo un conflicto concurrente. Inténtalo nuevamente.',
          );
        }

        if (error.code === 'P2002') {
          throw new ConflictException(
            'La referencia del pago ya existe',
          );
        }
      }

      throw error;
    }
  }

  // Consultar pedidos: ADMIN ve todos y CUSTOMER solo los propios.
  async findAll(userId: string, role: OrderRole) {
    return this.prisma.order.findMany({
      where:
        role === UserRole.ADMIN
          ? {}
          : { customerUserId: userId },
      include: {
        address: true,
        items: true,
        payment: true,
        statusHistory: {
          orderBy: {
            changedAt: 'asc',
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  // Consultar el detalle de un pedido propio o cualquier pedido como ADMIN.
  async findOne(id: string, userId: string, role: OrderRole) {
    const order = await this.prisma.order.findFirst({
      where: {
        id,
        ...(role === UserRole.ADMIN
          ? {}
          : { customerUserId: userId }),
      },
      include: {
        customer: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        address: true,
        items: {
          include: {
            product: true,
          },
        },
        payment: true,
        statusHistory: {
          orderBy: {
            changedAt: 'asc',
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Pedido no encontrado');
    }

    return order;
  }

  // Actualizar el estado logístico de un pedido.
  async updateStatus(
    orderId: string,
    adminUserId: string,
    dto: UpdateOrderStatusDto,
  ) {
    const newStatus =
      dto.status === 'IN_DELIVERY'
        ? OrderStatus.IN_DELIVERY
        : OrderStatus.DELIVERED;

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const order = await tx.order.findUnique({
            where: { id: orderId },
          });

          if (!order) {
            throw new NotFoundException('Pedido no encontrado');
          }

          // Solo permitimos transiciones válidas.
          const isValidTransition =
            (order.status === OrderStatus.PAID &&
              newStatus === OrderStatus.IN_DELIVERY) ||
            (order.status === OrderStatus.IN_DELIVERY &&
              newStatus === OrderStatus.DELIVERED);

          if (!isValidTransition) {
            throw new ConflictException(
              `No se puede cambiar el pedido de ${order.status} a ${newStatus}`,
            );
          }

          // Actualización condicional para evitar modificaciones simultáneas.
          const updateResult = await tx.order.updateMany({
            where: {
              id: orderId,
              status: order.status,
            },
            data: {
              status: newStatus,
            },
          });

          if (updateResult.count !== 1) {
            throw new ConflictException(
              'El pedido ya fue modificado. Actualiza la información e inténtalo nuevamente.',
            );
          }

          // Guardar el historial del cambio.
          await tx.orderStatusHistory.create({
            data: {
              orderId,
              changedByUserId: adminUserId,
              previousStatus: order.status,
              newStatus,
              note:
                newStatus === OrderStatus.IN_DELIVERY
                  ? 'Pedido entregado al servicio de reparto'
                  : 'Pedido entregado al cliente',
            },
          });

          return tx.order.findUniqueOrThrow({
            where: { id: orderId },
            include: {
              customer: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
              address: true,
              items: true,
              payment: true,
              statusHistory: {
                orderBy: {
                  changedAt: 'asc',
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
          'El pedido tuvo un conflicto concurrente. Inténtalo nuevamente.',
        );
      }

      throw error;
    }
  }

}
