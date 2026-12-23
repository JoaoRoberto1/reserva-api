import { BadRequestException, Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiBearerAuth, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { AvailabilityResponseDto } from './dto/availability-response.dto';
import { ReservationWindowDto } from './dto/reservation-window.dto';
import { ReservationsService } from './reservations.service';

const resourceIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new BadRequestException('O identificador do recurso deve ser um UUID válido.'),
});

@ApiTags('Disponibilidade')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Informe um token de acesso válido de um usuário ativo.' })
@Controller('resources')
export class AvailabilityController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Get(':id/availability')
  @ApiOperation({
    summary: 'Consultar disponibilidade de um recurso',
    description: 'Verifica um intervalo futuro [início, fim), com datas que incluem segundos e fuso horário (Z ou ±HH:MM). Retorna disponível, recurso inativo ou conflito de horário. A consulta não bloqueia o recurso nem garante a vaga; POST /api/v1/reservations confirma a reserva e verifica novamente os conflitos.',
  })
  @ApiParam({ name: 'id', format: 'uuid', description: 'Identificador do recurso.', example: '10c96d67-a31c-4daf-983e-03a0a6515840' })
  @ApiOkResponse({ description: 'Disponibilidade do recurso no intervalo consultado.', type: AvailabilityResponseDto })
  @ApiBadRequestResponse({ description: 'Identificador ou datas inválidas, início no passado ou fim não posterior ao início.' })
  @ApiNotFoundResponse({ description: 'Recurso não encontrado.' })
  availability(
    @Param('id', resourceIdPipe) id: string,
    @Query() query: ReservationWindowDto,
  ): Promise<AvailabilityResponseDto> {
    return this.reservationsService.availability(id, query);
  }
}
