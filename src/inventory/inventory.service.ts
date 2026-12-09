
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { MovementType } from '../generated/prisma/enums.js';
import { CreateStockMovementDto } from './dto/create-stock-movement.dto.js';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async createMovement(dto: CreateStockMovementDto) {
    // Las ventas y devoluciones tendrán sus propios flujos.
    const isEntry =
      dto.movementType === MovementType.PURCHASE ||
      dto.movementType === MovementType.ADJUSTMENT_IN;

    const isExit = dto.movementType === MovementType.ADJUSTMENT_OUT;

    if (!isEntry && !isExit) {
      throw new BadRequestException(
        'Este tipo de movimiento debe registrarse desde su módulo correspondiente',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Buscar el producto
      const product = await tx.product.findUnique({
        where: { id: dto.productId },
      });

      if (!product) {
        throw new NotFoundException('Producto no encontrado');
      }

      if (!product.isActive) {
        throw new BadRequestException(
          'No se puede modificar el inventario de un producto inactivo',
        );
      }

      const stockBefore = product.stock;

      // 2. Evitar que el inventario quede negativo
      if (isExit && stockBefore < dto.quantity) {
        throw new BadRequestException(
          `Stock insuficiente. Disponible: ${stockBefore}`,
        );
      }

      const stockAfter = isEntry
        ? stockBefore + dto.quantity
        : stockBefore - dto.quantity;

      // 3. Actualizar el stock de forma atómica.
      // La condición stock: stockBefore evita sobrescribir cambios
      // concurrentes realizados por otra operación.
      const updateResult = await tx.product.updateMany({
        where: {
          id: dto.productId,
          isActive: true,
          stock: stockBefore,
        },
        data: {
          stock: isEntry
            ? { increment: dto.quantity }
            : { decrement: dto.quantity },
        },
      });

      if (updateResult.count !== 1) {
        throw new ConflictException(
          'El stock cambió durante la operación. Vuelve a intentar.',
        );
      }

      // 4. Registrar el movimiento en el historial
      const movement = await tx.stockMovement.create({
        data: {
          productId: dto.productId,
          movementType: dto.movementType,
          quantity: dto.quantity,
          stockBefore,
          stockAfter,
          reason: dto.reason,
        },
        include: {
          product: true,
        },
      });

      return movement;
    });
  }

  async findMovementsByProduct(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException('Producto no encontrado');
    }

    return this.prisma.stockMovement.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
    });
  }
}
