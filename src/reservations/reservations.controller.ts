import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { ListReservationsQueryDto } from './dto/list-reservations-query.dto';
import { PaginatedReservationsResponseDto, ReservationResponseDto } from './dto/reservation-response.dto';
import { ReservationsService } from './reservations.service';

const reservationIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new BadRequestException('O identificador da reserva deve ser um UUID válido.'),
});

@ApiTags('Reservas')
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post()
  @ApiOperation({
    summary: 'Criar uma reserva',
    description: 'Reserva um recurso ativo para um intervalo futuro [início, fim). Informe datas com segundos e fuso horário (Z ou ±HH:MM). Reservas consecutivas são permitidas; reservas confirmadas sobrepostas são recusadas, inclusive em solicitações simultâneas. O status inicial é CONFIRMED e não deve ser enviado no corpo. Demonstração local, ainda sem autenticação.',
  })
  @ApiCreatedResponse({ description: 'Reserva confirmada.', type: ReservationResponseDto })
  @ApiBadRequestResponse({ description: 'Campos inválidos ou não reconhecidos, data sem fuso, início no passado ou fim não posterior ao início.' })
  @ApiNotFoundResponse({ description: 'Recurso não encontrado.' })
  @ApiConflictResponse({ description: 'Recurso inativo ou intervalo ocupado por outra reserva confirmada.' })
  create(@Body() dto: CreateReservationDto): Promise<ReservationResponseDto> {
    return this.reservationsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar reservas', description: 'Retorna reservas paginadas. Os filtros de recurso e status podem ser combinados.' })
  @ApiOkResponse({ description: 'Reservas e metadados da paginação.', type: PaginatedReservationsResponseDto })
  @ApiBadRequestResponse({ description: 'Paginação ou filtros inválidos.' })
  findAll(@Query() query: ListReservationsQueryDto): Promise<PaginatedReservationsResponseDto> {
    return this.reservationsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar uma reserva' })
  @ApiParam({ name: 'id', format: 'uuid', description: 'Identificador da reserva.', example: 'cfca89eb-d8d6-4a9d-a158-c17eef75fa80' })
  @ApiOkResponse({ description: 'Reserva encontrada.', type: ReservationResponseDto })
  @ApiBadRequestResponse({ description: 'O identificador da reserva deve ser um UUID válido.' })
  @ApiNotFoundResponse({ description: 'Reserva não encontrada.' })
  findOne(@Param('id', reservationIdPipe) id: string): Promise<ReservationResponseDto> {
    return this.reservationsService.findOne(id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancelar uma reserva',
    description: 'Cancela uma reserva confirmada antes de seu início e libera o intervalo. A operação é idempotente: repetir o cancelamento retorna a reserva já cancelada sem alterar seu instante de cancelamento. Uma reserva confirmada já iniciada não pode ser cancelada. Não envie corpo nesta requisição.',
  })
  @ApiParam({ name: 'id', format: 'uuid', description: 'Identificador da reserva.', example: 'cfca89eb-d8d6-4a9d-a158-c17eef75fa80' })
  @ApiOkResponse({ description: 'Reserva cancelada, ou já estava cancelada.', type: ReservationResponseDto })
  @ApiBadRequestResponse({ description: 'O identificador da reserva deve ser um UUID válido.' })
  @ApiNotFoundResponse({ description: 'Reserva não encontrada.' })
  @ApiConflictResponse({ description: 'Uma reserva confirmada já iniciada não pode ser cancelada.' })
  cancel(@Param('id', reservationIdPipe) id: string): Promise<ReservationResponseDto> {
    return this.reservationsService.cancel(id);
  }
}
