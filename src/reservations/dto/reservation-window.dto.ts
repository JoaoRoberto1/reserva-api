import { ApiProperty } from '@nestjs/swagger';
import { IsString, ValidateBy } from 'class-validator';
import { isReservationTimestamp, RESERVATION_TIMESTAMP_PATTERN } from '../reservation-window';

const exampleStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
exampleStart.setUTCMinutes(0, 0, 0);

export const reservationWindowExamples = {
  startsAt: exampleStart.toISOString(),
  endsAt: new Date(exampleStart.getTime() + 60 * 60 * 1000).toISOString(),
};

export class ReservationWindowDto {
  @ApiProperty({
    type: String,
    format: 'date-time',
    pattern: RESERVATION_TIMESTAMP_PATTERN,
    example: reservationWindowExamples.startsAt,
    description: 'Início futuro do intervalo. Use uma data real com segundos, fuso Z ou ±HH:MM e até 3 casas decimais. Não aceita espaços externos. O intervalo inclui o início e exclui o fim: [início, fim).',
  })
  @IsString({ message: 'O início deve ser um texto com data e fuso horário.' })
  @ValidateBy({ name: 'isReservationTimestamp', validator: { validate: isReservationTimestamp } }, {
    message: 'O início deve ser uma data válida, com segundos e fuso horário (Z ou ±HH:MM), e no máximo 3 casas decimais.',
  })
  startsAt!: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    pattern: RESERVATION_TIMESTAMP_PATTERN,
    example: reservationWindowExamples.endsAt,
    description: 'Fim posterior ao início, no mesmo formato de data e fuso horário. Uma reserva pode começar exatamente quando outra termina.',
  })
  @IsString({ message: 'O fim deve ser um texto com data e fuso horário.' })
  @ValidateBy({ name: 'isReservationTimestamp', validator: { validate: isReservationTimestamp } }, {
    message: 'O fim deve ser uma data válida, com segundos e fuso horário (Z ou ±HH:MM), e no máximo 3 casas decimais.',
  })
  endsAt!: string;
}
