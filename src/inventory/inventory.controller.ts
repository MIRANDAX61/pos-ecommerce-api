
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { InventoryService } from './inventory.service.js';
import { CreateStockMovementDto } from './dto/create-stock-movement.dto.js';
import { UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '../generated/prisma/enums.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

@ApiTags('Inventory')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Post('movements')
  @ApiOperation({
    summary: 'Registrar un movimiento de inventario',
  })
  createMovement(@Body() dto: CreateStockMovementDto) {
    return this.inventoryService.createMovement(dto);
  }

  @Get('products/:productId/movements')
  @ApiOperation({
    summary: 'Consultar el historial de movimientos de un producto',
  })
  @ApiParam({
    name: 'productId',
    description: 'UUID del producto',
  })
  findMovementsByProduct(
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.inventoryService.findMovementsByProduct(productId);
  }
}
