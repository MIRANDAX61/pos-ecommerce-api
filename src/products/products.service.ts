
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  private async validateCategory(categoryId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      throw new NotFoundException('Categoría no encontrada');
    }

    if (!category.isActive) {
      throw new BadRequestException(
        'No se pueden asignar productos a una categoría inactiva',
      );
    }
  }

  async create(createProductDto: CreateProductDto) {
    await this.validateCategory(createProductDto.categoryId);

    const existingProduct = await this.prisma.product.findUnique({
      where: { sku: createProductDto.sku },
    });

    if (existingProduct) {
      throw new ConflictException('El SKU ya está registrado');
    }

    return this.prisma.product.create({
      data: createProductDto,
      include: {
        category: true,
      },
    });
  }

  // Catálogo público: solamente productos activos,
  // con stock disponible y categoría activa.
  // No se expone purchaseCost.
  async findCatalog() {
    return this.prisma.product.findMany({
      where: {
        isActive: true,
        stock: {
          gt: 0,
        },
        category: {
          is: {
            isActive: true,
          },
        },
      },
      select: {
        id: true,
        sku: true,
        name: true,
        description: true,
        salePrice: true,
        stock: true,
        isActive: true,
        categoryId: true,
        createdAt: true,
        updatedAt: true,
        category: true,
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  // Detalle público: un producto debe estar disponible.
  async findCatalogOne(id: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id,
        isActive: true,
        stock: {
          gt: 0,
        },
        category: {
          is: {
            isActive: true,
          },
        },
      },
      select: {
        id: true,
        sku: true,
        name: true,
        description: true,
        salePrice: true,
        stock: true,
        isActive: true,
        categoryId: true,
        createdAt: true,
        updatedAt: true,
        category: true,
      },
    });

    if (!product) {
      throw new NotFoundException(
        'Producto no encontrado o no disponible',
      );
    }

    return product;
  }

  // Listado interno completo para ADMIN y CASHIER.
  async findAll() {
    return this.prisma.product.findMany({
      include: {
        category: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  // Consulta interna completa.
  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
      },
    });

    if (!product) {
      throw new NotFoundException('Producto no encontrado');
    }

    return product;
  }

  async update(id: string, updateProductDto: UpdateProductDto) {
    await this.findOne(id);

    if (updateProductDto.categoryId) {
      await this.validateCategory(updateProductDto.categoryId);
    }

    if (updateProductDto.sku) {
      const existingProduct = await this.prisma.product.findUnique({
        where: { sku: updateProductDto.sku },
      });

      if (existingProduct && existingProduct.id !== id) {
        throw new ConflictException('El SKU ya está registrado');
      }
    }

    return this.prisma.product.update({
      where: { id },
      data: updateProductDto,
      include: {
        category: true,
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    return this.prisma.product.update({
      where: { id },
      data: {
        isActive: false,
      },
    });
  }
}
