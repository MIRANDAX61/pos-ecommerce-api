
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { UserRole } from '../generated/prisma/enums.js';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

import type { AuthenticatedRequest } from '../auth/interfaces/authenticated-request.interface.js';

import { AddressesService } from './addresses.service.js';
import { CreateAddressDto } from './dto/create-address.dto.js';
import { UpdateAddressDto } from './dto/update-address.dto.js';

@ApiTags('Addresses')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
@Controller('addresses')
export class AddressesController {
  constructor(
    private readonly addressesService: AddressesService,
  ) {}

  private getUserId(request: AuthenticatedRequest): string {
    if (!request.user) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    return request.user.id;
  }

  @Post()
  @ApiOperation({
    summary: 'Registrar una dirección de entrega',
  })
  create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateAddressDto,
  ) {
    return this.addressesService.create(
      this.getUserId(request),
      dto,
    );
  }

  @Get()
  @ApiOperation({
    summary: 'Consultar las direcciones del cliente autenticado',
  })
  findAll(@Req() request: AuthenticatedRequest) {
    return this.addressesService.findAll(
      this.getUserId(request),
    );
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Consultar una dirección específica',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID de la dirección',
  })
  findOne(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.addressesService.findOne(
      this.getUserId(request),
      id,
    );
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar una dirección propia',
  })
  update(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.addressesService.update(
      this.getUserId(request),
      id,
      dto,
    );
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Eliminar una dirección propia',
  })
  remove(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.addressesService.remove(
      this.getUserId(request),
      id,
    );
  }
}
