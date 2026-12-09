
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

import { SalesService } from './sales.service.js';
import { CreateSaleDto } from './dto/create-sale.dto.js';

@ApiTags('Sales')
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Post()
  @ApiOperation({
    summary: 'Registrar una nueva venta POS',
  })
  create(@Body() dto: CreateSaleDto) {
    return this.salesService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Consultar el historial de ventas',
  })
  findAll() {
    return this.salesService.findAll();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Consultar una venta por su identificador',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID de la venta',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.salesService.findOne(id);
  }
}
