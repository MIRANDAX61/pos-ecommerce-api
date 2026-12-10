
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

import { CartStatus } from '../generated/prisma/enums.js';

import { AddCartItemDto } from './dto/add-cart-item.dto.js';
import { UpdateCartItemDto } from './dto/update-cart-item.dto.js';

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
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  // Consultar un carrito y calcular sus subtotales.
  private async getCartDetails(cartId: string) {
    const cart = await this.prisma.cart.findUnique({
      where: { id: cartId },
      include: {
        items: {
          orderBy: {
            createdAt: 'asc',
          },
          include: {
            product: {
              select: {
                id: true,
                sku: true,
                name: true,
                description: true,
                salePrice: true,
                stock: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!cart) {
      throw new NotFoundException('Carrito no encontrado');
    }

    let totalCents = 0;

    const items = cart.items.map((item) => {
      const unitPrice = item.product.salePrice.toString();

      const subtotalCents =
        toCents(unitPrice) * item.quantity;

      totalCents += subtotalCents;

      return {
        ...item,
        unitPrice,
        subtotal: fromCents(subtotalCents),
      };
    });

    return {
      ...cart,
      items,
      subtotal: fromCents(totalCents),
    };
  }

  // Obtener el carrito activo o crearlo si todavía no existe.
  async getMyCart(userId: string) {
    let cart = await this.prisma.cart.findFirst({
      where: {
        userId,
        status: CartStatus.ACTIVE,
      },
    });

    if (!cart) {
      cart = await this.prisma.cart.create({
        data: {
          userId,
          status: CartStatus.ACTIVE,
        },
      });
    }

    return this.getCartDetails(cart.id);
  }

  // Agregar un producto al carrito.
  async addItem(userId: string, dto: AddCartItemDto) {
    const cartId = await this.prisma.$transaction(async (tx) => {
      // Buscar el carrito activo del usuario.
      let cart = await tx.cart.findFirst({
        where: {
          userId,
          status: CartStatus.ACTIVE,
        },
      });

      // Crearlo si todavía no existe.
      if (!cart) {
        cart = await tx.cart.create({
          data: {
            userId,
            status: CartStatus.ACTIVE,
          },
        });
      }

      // Buscar y validar el producto.
      const product = await tx.product.findUnique({
        where: {
          id: dto.productId,
        },
      });

      if (!product) {
        throw new NotFoundException('Producto no encontrado');
      }

      if (!product.isActive) {
        throw new BadRequestException(
          'No puedes agregar un producto inactivo',
        );
      }

      // Buscar si el producto ya existe en el carrito.
      const existingItem = await tx.cartItem.findUnique({
        where: {
          cartId_productId: {
            cartId: cart.id,
            productId: product.id,
          },
        },
      });

      const newQuantity =
        (existingItem?.quantity ?? 0) + dto.quantity;

      if (!Number.isSafeInteger(newQuantity)) {
        throw new BadRequestException('Cantidad de productos inválida');
      }

      if (product.stock < newQuantity) {
        throw new BadRequestException(
          `Stock insuficiente para ${product.name}. Disponible: ${product.stock}`,
        );
      }

      // Crear el elemento o incrementar su cantidad.
      if (existingItem) {
        await tx.cartItem.update({
          where: {
            id: existingItem.id,
          },
          data: {
            quantity: newQuantity,
          },
        });
      } else {
        await tx.cartItem.create({
          data: {
            cartId: cart.id,
            productId: product.id,
            quantity: dto.quantity,
          },
        });
      }

      return cart.id;
    });

    return this.getCartDetails(cartId);
  }

  // Modificar la cantidad de un producto del carrito.
  async updateItem(
    userId: string,
    itemId: string,
    dto: UpdateCartItemDto,
  ) {
    const cartId = await this.prisma.$transaction(async (tx) => {
      // Buscar el elemento dentro del carrito del usuario.
      const item = await tx.cartItem.findFirst({
        where: {
          id: itemId,
          cart: {
            is: {
              userId,
              status: CartStatus.ACTIVE,
            },
          },
        },
        include: {
          product: true,
          cart: true,
        },
      });

      if (!item) {
        throw new NotFoundException(
          'Producto no encontrado en tu carrito',
        );
      }

      if (!item.product.isActive) {
        throw new BadRequestException(
          'Este producto ya no está disponible',
        );
      }

      if (item.product.stock < dto.quantity) {
        throw new BadRequestException(
          `Stock insuficiente para ${item.product.name}. Disponible: ${item.product.stock}`,
        );
      }

      await tx.cartItem.update({
        where: {
          id: itemId,
        },
        data: {
          quantity: dto.quantity,
        },
      });

      return item.cartId;
    });

    return this.getCartDetails(cartId);
  }

  // Eliminar un producto del carrito.
  async removeItem(userId: string, itemId: string) {
    const cartId = await this.prisma.$transaction(async (tx) => {
      const item = await tx.cartItem.findFirst({
        where: {
          id: itemId,
          cart: {
            is: {
              userId,
              status: CartStatus.ACTIVE,
            },
          },
        },
        select: {
          id: true,
          cartId: true,
        },
      });

      if (!item) {
        throw new NotFoundException(
          'Producto no encontrado en tu carrito',
        );
      }

      await tx.cartItem.delete({
        where: {
          id: itemId,
        },
      });

      return item.cartId;
    });

    return this.getCartDetails(cartId);
  }
}
