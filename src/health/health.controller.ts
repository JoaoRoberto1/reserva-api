import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../database/prisma.service';

@ApiTags('Status')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Verificar a disponibilidade da API e do banco de dados' })
  @ApiOkResponse({
    description: 'API e PostgreSQL disponíveis.',
    schema: { example: { status: 'ok', database: 'up', version: '0.2.0' } },
  })
  @ApiServiceUnavailableResponse({ description: 'Não foi possível consultar o PostgreSQL.' })
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'up', version: '0.2.0' };
    } catch {
      throw new ServiceUnavailableException({ status: 'error', database: 'down', version: '0.2.0' });
    }
  }
}
