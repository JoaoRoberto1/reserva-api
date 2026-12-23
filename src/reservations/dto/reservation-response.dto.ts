import { ApiProperty } from '@nestjs/swagger';
import { ReservationStatus } from '../../generated/prisma/client';
import { reservationWindowExamples } from './reservation-window.dto';

export class ReservationResponseDto {
  @ApiProperty({ format: 'uuid', example: 'cfca89eb-d8d6-4a9d-a158-c17eef75fa80' })
  id!: string;

  @ApiProperty({ format: 'uuid', example: '10c96d67-a31c-4daf-983e-03a0a6515840' })
  resourceId!: string;

  @ApiProperty({ example: 'Planejamento da equipe', minLength: 3, maxLength: 120 })
  title!: string;

  @ApiProperty({ example: 'Roberto Felix', minLength: 3, maxLength: 100, description: 'Nome do usuário autenticado no momento da criação. Reservas anteriores à autenticação preservam o nome informado originalmente.' })
  requesterName!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, example: 'cfca89eb-d8d6-4a9d-a158-c17eef75fa80', description: 'Usuário proprietário. Null somente em registros históricos anteriores à autenticação, visíveis apenas para administradores.' })
  ownerId!: string | null;

  @ApiProperty({ type: String, format: 'date-time', example: reservationWindowExamples.startsAt, description: 'Início da reserva, normalizado em UTC.' })
  startsAt!: Date;

  @ApiProperty({ type: String, format: 'date-time', example: reservationWindowExamples.endsAt, description: 'Fim exclusivo da reserva, normalizado em UTC.' })
  endsAt!: Date;

  @ApiProperty({ enum: ReservationStatus, enumName: 'ReservationStatus', example: ReservationStatus.CONFIRMED })
  status!: ReservationStatus;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: null, description: 'Instante do cancelamento, ou null se a reserva está confirmada.' })
  cancelledAt!: Date | null;

  @ApiProperty({ type: String, format: 'date-time', example: new Date().toISOString() })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time', example: new Date().toISOString() })
  updatedAt!: Date;
}

export class ReservationPaginationMetaDto {
  @ApiProperty({ example: 1, minimum: 1, maximum: 1_000_000 })
  page!: number;

  @ApiProperty({ example: 10, minimum: 1, maximum: 50 })
  limit!: number;

  @ApiProperty({ example: 1, minimum: 0, description: 'Total de reservas que atendem aos filtros.' })
  total!: number;

  @ApiProperty({ example: 1, minimum: 0, description: 'Quantidade de páginas. Zero quando não há resultados.' })
  totalPages!: number;
}

export class PaginatedReservationsResponseDto {
  @ApiProperty({ type: [ReservationResponseDto] })
  data!: ReservationResponseDto[];

  @ApiProperty({ type: ReservationPaginationMetaDto })
  meta!: ReservationPaginationMetaDto;
}
