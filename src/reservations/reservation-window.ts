import { BadRequestException } from '@nestjs/common';

export const RESERVATION_TIMESTAMP_PATTERN = '^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2}):(\\d{2})(?:\\.(\\d{1,3}))?(Z|([+-])(\\d{2}):(\\d{2}))$';

const timestampPattern = new RegExp(RESERVATION_TIMESTAMP_PATTERN);

/** Validates the written calendar date before Date can normalize an invalid day. */
export function isReservationTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = timestampPattern.exec(value);
  if (!match || match[0] !== value) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  const seconds = Number(match[6]);
  const offsetHours = Number(match[10] ?? 0);
  const offsetMinutes = Number(match[11] ?? 0);

  if (year < 1 || month < 1 || month > 12 || hours > 23 || minutes > 59 || seconds > 59) return false;
  if (offsetHours > 23 || offsetMinutes > 59) return false;

  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > daysInMonth[month - 1]) return false;

  return Number.isFinite(Date.parse(value));
}

export function parseReservationWindow(
  startsAt: string,
  endsAt: string,
  now: Date = new Date(),
): { startsAt: Date; endsAt: Date } {
  if (!isReservationTimestamp(startsAt)) {
    throw new BadRequestException('O início deve ser uma data válida, com segundos e fuso horário (Z ou ±HH:MM), e no máximo 3 casas decimais.');
  }
  if (!isReservationTimestamp(endsAt)) {
    throw new BadRequestException('O fim deve ser uma data válida, com segundos e fuso horário (Z ou ±HH:MM), e no máximo 3 casas decimais.');
  }

  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (end.getTime() <= start.getTime()) {
    throw new BadRequestException('O fim da reserva deve ser posterior ao início.');
  }
  if (!Number.isFinite(now.getTime())) {
    throw new BadRequestException('A data atual de referência é inválida.');
  }
  if (start.getTime() <= now.getTime()) {
    throw new BadRequestException('O início da reserva deve estar no futuro.');
  }

  return { startsAt: start, endsAt: end };
}
