
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('healthz')
export class HealthController {
  @Get()
  @ApiOperation({
    summary: 'Comprobar disponibilidad de la API',
  })
  check() {
    return {
      status: 'ok',
      service: 'pos-ecommerce-api',
      timestamp: new Date().toISOString(),
    };
  }
}
