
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

import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { MockPayService } from '../mockpay/mockpay.service.js';
import { CreateSocialOrderDto } from './dto/create-social-order.dto.js';
import { ConfirmSocialPaymentDto } from './dto/confirm-social-payment.dto.js';

import type {
  MockPayPaymentDetails,
} from '../mockpay/mockpay.service.js';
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
  constructor(
  private readonly prisma: PrismaService,
  private readonly mockPayService: MockPayService,
) {}

  async createCheckout(userId: string, dto: CheckoutDto) {
    try {
      const order = await this.prisma.$transaction(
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

      // Crear una intención de pago real en MockPay.
      const paymentIntent =
        await this.mockPayService.createPaymentIntent({
          amount: Number(order.total.toString()),
          currency: 'BOB',
          orderId: order.id,
        });

      // Guardar el identificador de la transacción de MockPay.
      const updatedPayment = await this.prisma.payment.update({
        where: {
          orderId: order.id,
        },
        data: {
          providerReference: paymentIntent.transactionId,
        },
      });

      // Devolver el pedido junto con la URL del checkout.
      return {
        ...order,
        payment: updatedPayment,
        checkoutUrl: paymentIntent.checkoutUrl,
      };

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



async createSocialOrder(
  adminUserId: string,
  dto: CreateSocialOrderDto,
) {
  if (new Set(dto.items.map((item) => item.productId)).size !== dto.items.length) {
    throw new BadRequestException(
      'No puedes repetir un producto en el mismo pedido',
    );
  }

  try {
    return await this.prisma.$transaction(
      async (tx) => {
        // 1. Verificar el cliente si tiene una cuenta registrada.
        if (dto.customerUserId) {
          const customer = await tx.user.findUnique({
            where: { id: dto.customerUserId },
            select: { id: true, role: true },
          });

          if (!customer || customer.role !== UserRole.CUSTOMER) {
            throw new NotFoundException(
              'Cliente registrado no encontrado',
            );
          }
        }

        // 2. Validar productos y calcular el total desde la BD.
        const orderItems: {
          productId: string;
          productName: string;
          quantity: number;
          unitPrice: string;
          unitCost: string;
          subtotal: string;
        }[] = [];

        let totalCents = 0;

        for (const item of dto.items) {
          const product = await tx.product.findUnique({
            where: { id: item.productId },
          });

          if (!product || !product.isActive) {
            throw new BadRequestException(
              `El producto ${item.productId} no está disponible`,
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
              'El total del pedido es demasiado grande',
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

        // 3. Generar número único de pedido SOCIAL.
        const orderNumber =
          `SOC-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

        // 4. Crear pedido, detalles, pago e historial.
        return tx.order.create({
          data: {
            orderNumber,
            customerUserId: dto.customerUserId ?? null,
            addressId: null,
            cartId: null,

            source: OrderSource.SOCIAL,
            status: OrderStatus.PENDING,

            customerName: dto.customerName,
            customerPhone: dto.customerPhone,
            deliveryAddress: dto.deliveryAddress,
            deliveryReference: dto.deliveryReference ?? null,

            total: fromCents(totalCents),
            createdByUserId: adminUserId,

            items: {
              create: orderItems,
            },

            payment: {
              create: {
                provider: `MANUAL_${dto.paymentMethod}`,
                amount: fromCents(totalCents),
                status: PaymentStatus.PENDING,
              },
            },

            statusHistory: {
              create: {
                changedByUserId: adminUserId,
                previousStatus: null,
                newStatus: OrderStatus.PENDING,
                note: 'Pedido SOCIAL creado por administrador',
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
      'code' in error
    ) {
      if (error.code === 'P2034') {
        throw new ConflictException(
          'Conflicto concurrente al crear el pedido SOCIAL. Inténtalo nuevamente.',
        );
      }

      if (error.code === 'P2002') {
        throw new ConflictException(
          'El pedido SOCIAL ya existe o tiene un identificador duplicado',
        );
      }
    }

    throw error;
  }
}



async confirmSocialPayment(
  orderId: string,
  adminUserId: string,
  dto: ConfirmSocialPaymentDto,
) {
  try {
    return await this.prisma.$transaction(
      async (tx) => {
        // 1. Buscar el pedido y su pago.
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

        if (order.source !== OrderSource.SOCIAL) {
          throw new BadRequestException(
            'Este endpoint solamente permite confirmar pedidos SOCIAL',
          );
        }

        if (!order.payment) {
          throw new NotFoundException(
            'El pedido no tiene un pago registrado',
          );
        }

        // 2. Verificar que sea un pago manual pendiente.
        if (!order.payment.provider.startsWith('MANUAL_')) {
          throw new ConflictException(
            'El pedido no tiene un método de pago manual',
          );
        }

        if (
          order.status !== OrderStatus.PENDING ||
          order.payment.status !== PaymentStatus.PENDING
        ) {
          throw new ConflictException(
            'El pedido o el pago ya fueron procesados',
          );
        }

        if (order.items.length === 0) {
          throw new ConflictException(
            'El pedido no contiene productos',
          );
        }

        // 3. Descontar inventario y registrar movimientos.
        for (const item of order.items) {
          const product = await tx.product.findUnique({
            where: { id: item.productId },
          });

          if (!product || !product.isActive) {
            throw new ConflictException(
              `El producto ${item.productName} ya no está disponible`,
            );
          }

          if (product.stock < item.quantity) {
            throw new ConflictException(
              `Stock insuficiente para ${product.name}. Disponible: ${product.stock}`,
            );
          }

          const stockUpdate = await tx.product.updateMany({
            where: {
              id: product.id,
              isActive: true,
              stock: product.stock,
              AND: [
                {
                  stock: {
                    gte: item.quantity,
                  },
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
              `El stock de ${product.name} cambió durante el procesamiento`,
            );
          }

          await tx.stockMovement.create({
            data: {
              productId: product.id,
              performedByUserId: adminUserId,
              orderItemId: item.id,
              movementType: MovementType.ONLINE_ORDER,
              quantity: item.quantity,
              stockBefore: product.stock,
              stockAfter: product.stock - item.quantity,
              reason: `Pedido SOCIAL ${order.orderNumber} pagado manualmente`,
            },
          });
        }

        // 4. Confirmar el pago.
        await tx.payment.update({
          where: {
            id: order.payment.id,
          },
          data: {
            status: PaymentStatus.APPROVED,
            paidAt: new Date(),
            ...(dto.reference?.trim()
              ? { providerReference: dto.reference.trim() }
              : {}),
          },
        });

        // 5. Actualizar el estado del pedido.
        const orderUpdate = await tx.order.updateMany({
          where: {
            id: order.id,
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

        // 6. Registrar el historial.
        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            changedByUserId: adminUserId,
            previousStatus: OrderStatus.PENDING,
            newStatus: OrderStatus.PAID,
            note: 'Pago manual confirmado por administrador',
          },
        });

        // 7. Devolver el pedido actualizado.
        return tx.order.findUniqueOrThrow({
          where: {
            id: order.id,
          },
          include: {
            customer: {
              select: {
                id: true,
                fullName: true,
                email: true,
              },
            },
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
      'code' in error
    ) {
      if (error.code === 'P2034') {
        throw new ConflictException(
          'Conflicto concurrente al confirmar el pago SOCIAL',
        );
      }

      if (error.code === 'P2002') {
        throw new ConflictException(
          'La referencia del pago ya está registrada',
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

  async processMockPayWebhook(
    verifiedPayment: MockPayPaymentDetails,
    event: 'payment.succeeded' | 'payment.failed',
  ) {
    const isApproved = event === 'payment.succeeded';

    // 1. Comprobar que el evento coincida con el estado real.
    const expectedProviderStatus = isApproved
      ? 'SUCCEEDED'
      : 'FAILED';

    if (verifiedPayment.status !== expectedProviderStatus) {
      throw new ConflictException(
        'El evento recibido no coincide con el estado real de MockPay',
      );
    }

    // 2. Nuestro comercio trabaja en bolivianos.
    if (verifiedPayment.currency !== 'BOB') {
      throw new ConflictException(
        'La moneda de la transacción no coincide con BOB',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // 3. Buscar el pedido y su pago.
          const order = await tx.order.findUnique({
            where: {
              id: verifiedPayment.metadata.order_id,
            },
            include: {
              payment: true,
              items: true,
            },
          });

          if (!order) {
            throw new NotFoundException(
              'Pedido asociado a la transacción no encontrado',
            );
          }

          if (!order.payment) {
            throw new NotFoundException(
              'El pedido no tiene un pago registrado',
            );
          }

          // 4. Comprobar que la transacción pertenece al pedido.
          if (
            order.payment.provider !== 'MOCKPAY' ||
            order.payment.providerReference !== verifiedPayment.id
          ) {
            throw new ConflictException(
              'La transacción no coincide con el pago registrado',
            );
          }

          // 5. Comprobar que los importes coincidan.
          const providerAmount = toCents(
            String(verifiedPayment.amount),
          );

          const orderAmount = toCents(
            order.total.toString(),
          );

          const paymentAmount = toCents(
            order.payment.amount.toString(),
          );

          if (
            providerAmount !== orderAmount ||
            providerAmount !== paymentAmount
          ) {
            throw new ConflictException(
              'El importe de la transacción no coincide con el pedido',
            );
          }

          // 6. Comprobar si ya procesamos esta notificación.
          const alreadyApproved =
            isApproved &&
            order.status === OrderStatus.PAID &&
            order.payment.status === PaymentStatus.APPROVED;

          const alreadyRejected =
            !isApproved &&
            order.status === OrderStatus.CANCELLED &&
            order.payment.status === PaymentStatus.REJECTED;

          if (alreadyApproved || alreadyRejected) {
            return {
              received: true,
              processed: false,
              duplicate: true,
              orderId: order.id,
              status: order.status,
              message: 'Esta notificación ya fue procesada',
            };
          }

          if (
            order.status !== OrderStatus.PENDING ||
            order.payment.status !== PaymentStatus.PENDING
          ) {
            throw new ConflictException(
              'El pedido o el pago ya tiene un estado diferente de PENDING',
            );
          }

          if (order.items.length === 0) {
            throw new ConflictException(
              'El pedido no contiene productos',
            );
          }

          // 7. Procesar el pago rechazado.
          if (!isApproved) {
            const paymentUpdate = await tx.payment.updateMany({
              where: {
                id: order.payment.id,
                status: PaymentStatus.PENDING,
                providerReference: verifiedPayment.id,
              },
              data: {
                status: PaymentStatus.REJECTED,
              },
            });

            if (paymentUpdate.count !== 1) {
              throw new ConflictException(
                'El pago ya fue modificado',
              );
            }

            const orderUpdate = await tx.order.updateMany({
              where: {
                id: order.id,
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
                orderId: order.id,
                changedByUserId: null,
                previousStatus: OrderStatus.PENDING,
                newStatus: OrderStatus.CANCELLED,
                note: 'Pago rechazado por MockPay',
              },
            });
          }

          // 8. Procesar el pago aprobado.
          if (isApproved) {
            for (const item of order.items) {
              const product = await tx.product.findUnique({
                where: {
                  id: item.productId,
                },
              });

              if (!product || !product.isActive) {
                throw new ConflictException(
                  `El producto ${item.productName} ya no está disponible`,
                );
              }

              if (product.stock < item.quantity) {
                throw new ConflictException(
                  `Stock insuficiente para ${product.name}. Disponible: ${product.stock}`,
                );
              }

              // Descuento condicional para prevenir sobreventa.
              const stockUpdate = await tx.product.updateMany({
                where: {
                  id: product.id,
                  isActive: true,
                  stock: product.stock,
                  AND: [
                    {
                      stock: {
                        gte: item.quantity,
                      },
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
                  `El stock de ${product.name} cambió durante el procesamiento`,
                );
              }

              // Registrar el movimiento del inventario.
              await tx.stockMovement.create({
                data: {
                  productId: product.id,
                  performedByUserId: null,
                  orderItemId: item.id,
                  movementType: MovementType.ONLINE_ORDER,
                  quantity: item.quantity,
                  stockBefore: product.stock,
                  stockAfter: product.stock - item.quantity,
                  reason: `Pedido web ${order.orderNumber} pagado mediante MockPay`,
                },
              });
            }

            // Confirmar el pago.
            const paymentUpdate = await tx.payment.updateMany({
              where: {
                id: order.payment.id,
                status: PaymentStatus.PENDING,
                providerReference: verifiedPayment.id,
              },
              data: {
                status: PaymentStatus.APPROVED,
                paidAt: new Date(),
              },
            });

            if (paymentUpdate.count !== 1) {
              throw new ConflictException(
                'El pago ya fue procesado',
              );
            }

            // Cambiar el pedido a PAGADO.
            const orderUpdate = await tx.order.updateMany({
              where: {
                id: order.id,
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

            await tx.orderStatusHistory.create({
              data: {
                orderId: order.id,
                changedByUserId: null,
                previousStatus: OrderStatus.PENDING,
                newStatus: OrderStatus.PAID,
                note: 'Pago confirmado mediante webhook de MockPay',
              },
            });
          }

          // 9. Devolver el pedido actualizado.
          return tx.order.findUniqueOrThrow({
            where: {
              id: order.id,
            },
            include: {
              payment: true,
              items: true,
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
          'Conflicto concurrente al procesar la notificación de MockPay',
        );
      }

      throw error;
    }
  }

}
