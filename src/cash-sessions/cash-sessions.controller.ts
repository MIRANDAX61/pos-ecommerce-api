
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

import { CashSessionsService } from './cash-sessions.service.js';
import { OpenCashSessionDto } from './dto/open-cash-session.dto.js';
import { CloseCashSessionDto } from './dto/close-cash-session.dto.js';

@ApiTags('Cash Sessions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.CASHIER)
@Controller('cash-sessions')
export class CashSessionsController {
  constructor(
    private readonly cashSessionsService: CashSessionsService,
  ) {}

  private getUserId(request: AuthenticatedRequest): string {
    if (!request.user) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    return request.user.id;
  }

  @Post()
  @ApiOperation({ summary: 'Abrir una nueva sesión de caja' })
  open(
    @Req() request: AuthenticatedRequest,
    @Body() dto: OpenCashSessionDto,
  ) {
    return this.cashSessionsService.open(
      this.getUserId(request),
      dto,
    );
  }

  @Get('me/open')
  @ApiOperation({ summary: 'Consultar la caja abierta del usuario autenticado' })
  findMyOpenSession(@Req() request: AuthenticatedRequest) {
    return this.cashSessionsService.findOpenByCashier(
      this.getUserId(request),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar una sesión propia de caja' })
  @ApiParam({ name: 'id', description: 'UUID de la sesión de caja' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.cashSessionsService.findOne(
      id,
      this.getUserId(request),
    );
  }

  @Patch(':id/close')
  @ApiOperation({ summary: 'Cerrar y conciliar una sesión propia de caja' })
  close(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: CloseCashSessionDto,
  ) {
    return this.cashSessionsService.close(
      id,
      this.getUserId(request),
      dto,
    );
  }
}
