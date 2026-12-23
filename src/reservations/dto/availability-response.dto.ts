import { ApiProperty } from '@nestjs/swagger';
import { reservationWindowExamples } from './reservation-window.dto';

export type AvailabilityReason = 'AVAILABLE' | 'RESOURCE_INACTIVE' | 'OVERLAP';

export class AvailabilityResponseDto {
  @ApiProperty({ format: 'uuid', example: '10c96d67-a31c-4daf-983e-03a0a6515840' })
  resourceId!: string;

  @ApiProperty({ type: String, format: 'date-time', example: reservationWindowExamples.startsAt })
  startsAt!: Date;

  @ApiProperty({ type: String, format: 'date-time', example: reservationWindowExamples.endsAt })
  endsAt!: Date;

  @ApiProperty({ example: true, description: 'Disponibilidade no instante da consulta. Esta resposta não garante a vaga; a criação da reserva verifica novamente os conflitos.' })
  available!: boolean;

  @ApiProperty({ enum: ['AVAILABLE', 'RESOURCE_INACTIVE', 'OVERLAP'], enumName: 'AvailabilityReason', example: 'AVAILABLE', description: 'AVAILABLE: livre; RESOURCE_INACTIVE: recurso inativo; OVERLAP: há uma reserva confirmada sobreposta.' })
  reason!: AvailabilityReason;
}
