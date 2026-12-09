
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

@ApiTags('Inventory')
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
