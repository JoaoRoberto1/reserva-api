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
  ApiBearerAuth,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/current-user.decorator';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { ListReservationsQueryDto } from './dto/list-reservations-query.dto';
import { PaginatedReservationsResponseDto, ReservationResponseDto } from './dto/reservation-response.dto';
import { ReservationsService } from './reservations.service';

const reservationIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new BadRequestException('O identificador da reserva deve ser um UUID válido.'),
});

@ApiTags('Reservas')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Informe um token de acesso válido de um usuário ativo.' })
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post()
  @ApiOperation({
    summary: 'Criar uma reserva',
    description: 'Reserva um recurso ativo para um intervalo futuro [início, fim). Informe datas com segundos e fuso horário (Z ou ±HH:MM). Reservas consecutivas são permitidas; reservas confirmadas sobrepostas são recusadas, inclusive em solicitações simultâneas. O proprietário e seu nome vêm do usuário autenticado. Não envie ownerId, requesterName ou status no corpo.',
  })
  @ApiCreatedResponse({ description: 'Reserva confirmada.', type: ReservationResponseDto })
  @ApiBadRequestResponse({ description: 'Campos inválidos ou não reconhecidos, data sem fuso, início no passado ou fim não posterior ao início.' })
  @ApiNotFoundResponse({ description: 'Recurso não encontrado.' })
  @ApiConflictResponse({ description: 'Recurso inativo ou intervalo ocupado por outra reserva confirmada.' })
  create(@Body() dto: CreateReservationDto, @CurrentUser() actor: AuthenticatedUser): Promise<ReservationResponseDto> {
    return this.reservationsService.create(dto, actor);
  }

  @Get()
  @ApiOperation({ summary: 'Listar reservas', description: 'Usuários recebem apenas suas próprias reservas; administradores recebem todas, incluindo registros históricos sem proprietário. Os filtros de recurso e status podem ser combinados.' })
  @ApiOkResponse({ description: 'Reservas e metadados da paginação.', type: PaginatedReservationsResponseDto })
  @ApiBadRequestResponse({ description: 'Paginação ou filtros inválidos.' })
  findAll(@Query() query: ListReservationsQueryDto, @CurrentUser() actor: AuthenticatedUser): Promise<PaginatedReservationsResponseDto> {
    return this.reservationsService.findAll(query, actor);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar uma reserva', description: 'Acessível ao proprietário ou a administradores. Retorna 404 para reservas de outro usuário.' })
  @ApiParam({ name: 'id', format: 'uuid', description: 'Identificador da reserva.', example: 'cfca89eb-d8d6-4a9d-a158-c17eef75fa80' })
  @ApiOkResponse({ description: 'Reserva encontrada.', type: ReservationResponseDto })
  @ApiBadRequestResponse({ description: 'O identificador da reserva deve ser um UUID válido.' })
  @ApiNotFoundResponse({ description: 'Reserva não encontrada.' })
  findOne(@Param('id', reservationIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser): Promise<ReservationResponseDto> {
    return this.reservationsService.findOne(id, actor);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancelar uma reserva',
    description: 'O proprietário ou um administrador pode cancelar antes do início e liberar o intervalo. Retorna 404 para reservas de outro usuário. A operação é idempotente: repetir o cancelamento retorna a reserva já cancelada sem alterar seu instante de cancelamento. Uma reserva confirmada já iniciada não pode ser cancelada. Não envie corpo nesta requisição.',
  })
  @ApiParam({ name: 'id', format: 'uuid', description: 'Identificador da reserva.', example: 'cfca89eb-d8d6-4a9d-a158-c17eef75fa80' })
  @ApiOkResponse({ description: 'Reserva cancelada, ou já estava cancelada.', type: ReservationResponseDto })
  @ApiBadRequestResponse({ description: 'O identificador da reserva deve ser um UUID válido.' })
  @ApiNotFoundResponse({ description: 'Reserva não encontrada.' })
  @ApiConflictResponse({ description: 'Uma reserva confirmada já iniciada não pode ser cancelada.' })
  cancel(@Param('id', reservationIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser): Promise<ReservationResponseDto> {
    return this.reservationsService.cancel(id, actor);
  }
}
