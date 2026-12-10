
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

import { CartService } from './cart.service.js';
import { AddCartItemDto } from './dto/add-cart-item.dto.js';
import { UpdateCartItemDto } from './dto/update-cart-item.dto.js';

@ApiTags('Cart')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  private getUserId(request: AuthenticatedRequest): string {
    if (!request.user) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    return request.user.id;
  }

  @Get()
  @ApiOperation({
    summary: 'Consultar el carrito activo del cliente',
  })
  getMyCart(@Req() request: AuthenticatedRequest) {
    return this.cartService.getMyCart(this.getUserId(request));
  }

  @Post('items')
  @ApiOperation({
    summary: 'Agregar un producto al carrito',
  })
  addItem(
    @Req() request: AuthenticatedRequest,
    @Body() dto: AddCartItemDto,
  ) {
    return this.cartService.addItem(
      this.getUserId(request),
      dto,
    );
  }

  @Patch('items/:itemId')
  @ApiOperation({
    summary: 'Actualizar la cantidad de un producto del carrito',
  })
  @ApiParam({
    name: 'itemId',
    description: 'UUID del elemento del carrito',
  })
  updateItem(
    @Req() request: AuthenticatedRequest,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return this.cartService.updateItem(
      this.getUserId(request),
      itemId,
      dto,
    );
  }

  @Delete('items/:itemId')
  @ApiOperation({
    summary: 'Eliminar un producto del carrito',
  })
  @ApiParam({
    name: 'itemId',
    description: 'UUID del elemento del carrito',
  })
  removeItem(
    @Req() request: AuthenticatedRequest,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ) {
    return this.cartService.removeItem(
      this.getUserId(request),
      itemId,
    );
  }
}
