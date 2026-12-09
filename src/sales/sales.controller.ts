
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface.js';

import { SalesService } from './sales.service.js';
import { CreateSaleDto } from './dto/create-sale.dto.js';

@ApiTags('Sales')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.CASHIER)
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  private getAuthenticatedUser(
    request: AuthenticatedRequest,
  ): AuthenticatedUser {
    if (!request.user) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    return request.user;
  }

  @Post()
  @ApiOperation({
    summary: 'Registrar una nueva venta POS',
  })
  create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateSaleDto,
  ) {
    const user = this.getAuthenticatedUser(request);

    return this.salesService.create(user.id, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Consultar el historial de ventas según el rol',
  })
  findAll(@Req() request: AuthenticatedRequest) {
    const user = this.getAuthenticatedUser(request);

    return this.salesService.findAll(user.id, user.role);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Consultar una venta por su identificador',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID de la venta',
  })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const user = this.getAuthenticatedUser(request);

    return this.salesService.findOne(id, user.id, user.role);
  }
}
