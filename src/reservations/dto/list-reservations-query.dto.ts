import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsUUID, Max, Min, ValidateIf } from 'class-validator';
import { ReservationStatus } from '../../generated/prisma/client';
import { parseIntegerQuery } from '../../resources/dto/resource-transforms';

export class ListReservationsQueryDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1, maximum: 1_000_000, description: 'Página desejada, iniciando em 1.' })
  @Transform(parseIntegerQuery)
  @IsInt({ message: 'A página deve ser um número inteiro.' })
  @Min(1, { message: 'A página deve ser pelo menos 1.' })
  @Max(1_000_000, { message: 'A página deve ser no máximo 1000000.' })
  page: number = 1;

  @ApiPropertyOptional({ type: Number, default: 10, minimum: 1, maximum: 50, description: 'Quantidade de reservas por página.' })
  @Transform(parseIntegerQuery)
  @IsInt({ message: 'O limite deve ser um número inteiro.' })
  @Min(1, { message: 'O limite deve ser pelo menos 1.' })
  @Max(50, { message: 'O limite deve ser no máximo 50.' })
  limit: number = 10;

  @ApiPropertyOptional({ format: 'uuid', description: 'Filtra as reservas de um recurso.' })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsUUID('all', { message: 'O identificador do recurso deve ser um UUID válido.' })
  resourceId?: string;

  @ApiPropertyOptional({ enum: ReservationStatus, enumName: 'ReservationStatus', description: 'Filtra por CONFIRMED ou CANCELLED. Se omitido, retorna ambos.' })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(ReservationStatus, { message: 'O status deve ser CONFIRMED ou CANCELLED.' })
  status?: ReservationStatus;
}
