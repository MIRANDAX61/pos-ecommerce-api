
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';

import {
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { CashSessionsService } from './cash-sessions.service.js';
import { OpenCashSessionDto } from './dto/open-cash-session.dto.js';
import { CloseCashSessionDto } from './dto/close-cash-session.dto.js';

@ApiTags('Cash Sessions')
@Controller('cash-sessions')
export class CashSessionsController {
  constructor(
    private readonly cashSessionsService: CashSessionsService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Abrir una nueva sesión de caja' })
  open(@Body() dto: OpenCashSessionDto) {
    return this.cashSessionsService.open(dto);
  }

  @Get('cashier/:cashierId/open')
  @ApiOperation({ summary: 'Consultar la caja abierta de un cajero' })
  @ApiParam({ name: 'cashierId', description: 'UUID del cajero' })
  findOpenByCashier(
    @Param('cashierId', ParseUUIDPipe) cashierId: string,
  ) {
    return this.cashSessionsService.findOpenByCashier(cashierId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar una sesión de caja' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.cashSessionsService.findOne(id);
  }

  @Patch(':id/close')
  @ApiOperation({ summary: 'Cerrar y conciliar una sesión de caja' })
  close(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseCashSessionDto,
  ) {
    return this.cashSessionsService.close(id, dto);
  }
}
