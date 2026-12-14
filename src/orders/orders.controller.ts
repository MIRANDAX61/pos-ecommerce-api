
import {
  Body,
  Controller,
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

import { OrdersService } from './orders.service.js';
import { CheckoutDto } from './dto/checkout.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { CreateSocialOrderDto } from './dto/create-social-order.dto.js';
import { ConfirmSocialPaymentDto } from './dto/confirm-social-payment.dto.js';

@ApiTags('Orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
  ) {}

  @Post('checkout')
  @ApiOperation({
    summary: 'Crear un pedido desde el carrito del cliente',
  })
  checkout(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CheckoutDto,
  ) {
    if (!request.user) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    return this.ordersService.createCheckout(
      request.user.id,
      dto,
    );
  }


  @Post('social')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Crear un pedido proveniente de redes sociales',
  })
  createSocialOrder(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateSocialOrderDto,
  ) {
    if (!request.user) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    return this.ordersService.createSocialOrder(
      request.user.id,
      dto,
    );
  }

  @Patch(':id/social-payment')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Confirmar manualmente el pago de un pedido SOCIAL',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID del pedido',
  })
  confirmSocialPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: ConfirmSocialPaymentDto,
  ) {
    if (!request.user) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    return this.ordersService.confirmSocialPayment(
      id,
      request.user.id,
      dto,
    );
  }
  
  @Get()
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Consultar pedidos según el rol del usuario',
  })
  findAll(@Req() request: AuthenticatedRequest) {
    if (!request.user) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    return this.ordersService.findAll(
      request.user.id,
      request.user.role,
    );
  }

  @Get(':id')
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Consultar el detalle de un pedido',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID del pedido',
  })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!request.user) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    return this.ordersService.findOne(
      id,
      request.user.id,
      request.user.role,
    );
  }

  @Patch(':id/status')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Actualizar el estado logístico de un pedido',
  })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    if (!request.user) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    return this.ordersService.updateStatus(
      id,
      request.user.id,
      dto,
    );
  }
}
