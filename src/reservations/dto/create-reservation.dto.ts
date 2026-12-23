import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, IsUUID, MaxLength, MinLength, NotContains } from 'class-validator';
import { trimString } from '../../resources/dto/resource-transforms';
import { ReservationWindowDto } from './reservation-window.dto';

export class CreateReservationDto extends ReservationWindowDto {
  @ApiProperty({
    format: 'uuid',
    example: '10c96d67-a31c-4daf-983e-03a0a6515840',
    description: 'Identificador de um recurso ativo. Copie o id retornado por GET /api/v1/resources.',
  })
  @IsUUID('all', { message: 'O identificador do recurso deve ser um UUID válido.' })
  resourceId!: string;

  @ApiProperty({
    example: 'Planejamento da equipe',
    minLength: 3,
    maxLength: 120,
    description: 'Título da reserva. Espaços externos são removidos.',
  })
  @Transform(trimString)
  @IsString({ message: 'O título deve ser um texto.' })
  @MinLength(3, { message: 'O título deve ter pelo menos 3 caracteres.' })
  @MaxLength(120, { message: 'O título deve ter no máximo 120 caracteres.' })
  @NotContains('\u0000', { message: 'O título não pode conter o caractere nulo (U+0000).' })
  title!: string;

  @ApiProperty({
    example: 'Roberto Felix',
    minLength: 3,
    maxLength: 100,
    description: 'Nome informado pelo solicitante. Espaços externos são removidos. Nesta etapa de demonstração, esse campo não representa uma identidade autenticada.',
  })
  @Transform(trimString)
  @IsString({ message: 'O nome do solicitante deve ser um texto.' })
  @MinLength(3, { message: 'O nome do solicitante deve ter pelo menos 3 caracteres.' })
  @MaxLength(100, { message: 'O nome do solicitante deve ter no máximo 100 caracteres.' })
  @NotContains('\u0000', { message: 'O nome do solicitante não pode conter o caractere nulo (U+0000).' })
  requesterName!: string;
}
