
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

import { CreateAddressDto } from './dto/create-address.dto.js';
import { UpdateAddressDto } from './dto/update-address.dto.js';

@Injectable()
export class AddressesService {
  constructor(private readonly prisma: PrismaService) {}

  private handleTransactionError(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2034'
    ) {
      throw new ConflictException(
        'La dirección tuvo un conflicto concurrente. Inténtalo nuevamente.',
      );
    }

    throw error;
  }

  // Registrar una dirección para el usuario autenticado.
  async create(userId: string, dto: CreateAddressDto) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Comprobar si el cliente ya tiene direcciones.
          const existingAddress = await tx.address.findFirst({
            where: { userId },
            select: { id: true },
          });

          // La primera dirección será predeterminada.
          const shouldBeDefault =
            dto.isDefault ?? !existingAddress;

          // Si será predeterminada, desmarcar las anteriores.
          if (shouldBeDefault) {
            await tx.address.updateMany({
              where: {
                userId,
                isDefault: true,
              },
              data: {
                isDefault: false,
              },
            });
          }

          return tx.address.create({
            data: {
              userId,
              recipientName: dto.recipientName,
              phone: dto.phone,
              addressLine: dto.addressLine,
              city: dto.city,
              department: dto.department,
              country: dto.country ?? 'Bolivia',
              reference: dto.reference,
              isDefault: shouldBeDefault,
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

  // Consultar todas las direcciones del usuario.
  async findAll(userId: string) {
    return this.prisma.address.findMany({
      where: { userId },
      orderBy: [
        { isDefault: 'desc' },
        { createdAt: 'asc' },
      ],
    });
  }

  // Consultar una dirección propia.
  async findOne(userId: string, id: string) {
    const address = await this.prisma.address.findFirst({
      where: {
        id,
        userId,
      },
    });

    if (!address) {
      throw new NotFoundException(
        'Dirección no encontrada',
      );
    }

    return address;
  }

  // Actualizar una dirección propia.
  async update(
    userId: string,
    id: string,
    dto: UpdateAddressDto,
  ) {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException(
        'Debes proporcionar al menos un campo para actualizar',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const address = await tx.address.findFirst({
            where: {
              id,
              userId,
            },
          });

          if (!address) {
            throw new NotFoundException(
              'Dirección no encontrada',
            );
          }

          // Si se establece como predeterminada,
          // desmarcar las demás direcciones del usuario.
          if (dto.isDefault === true) {
            await tx.address.updateMany({
              where: {
                userId,
                isDefault: true,
              },
              data: {
                isDefault: false,
              },
            });
          }

          return tx.address.update({
            where: { id },
            data: dto,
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

  // Eliminar una dirección propia.
  async remove(userId: string, id: string) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const address = await tx.address.findFirst({
            where: {
              id,
              userId,
            },
          });

          if (!address) {
            throw new NotFoundException(
              'Dirección no encontrada',
            );
          }

          // Eliminar la dirección.
          await tx.address.delete({
            where: { id },
          });

          let newDefaultAddress = null;

          // Si eliminamos la predeterminada,
          // seleccionar otra como predeterminada.
          if (address.isDefault) {
            const nextAddress = await tx.address.findFirst({
              where: { userId },
              orderBy: { createdAt: 'asc' },
            });

            if (nextAddress) {
              newDefaultAddress = await tx.address.update({
                where: { id: nextAddress.id },
                data: { isDefault: true },
              });
            }
          }

          return {
            message: 'Dirección eliminada correctamente',
            deletedAddress: address,
            newDefaultAddress,
          };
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
