import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsString, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { ResourceType } from '../../generated/prisma/client';
import { parseBooleanQuery, parseIntegerQuery, trimString } from './resource-transforms';

export class ListResourcesQueryDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1, maximum: 1_000_000, description: 'Página desejada, iniciando em 1.' })
  @Transform(parseIntegerQuery)
  @IsInt({ message: 'A página deve ser um número inteiro.' })
  @Min(1, { message: 'A página deve ser pelo menos 1.' })
  @Max(1_000_000, { message: 'A página deve ser no máximo 1000000.' })
  page: number = 1;

  @ApiPropertyOptional({ type: Number, default: 10, minimum: 1, maximum: 50, description: 'Quantidade de recursos por página.' })
  @Transform(parseIntegerQuery)
  @IsInt({ message: 'O limite deve ser um número inteiro.' })
  @Min(1, { message: 'O limite deve ser pelo menos 1.' })
  @Max(50, { message: 'O limite deve ser no máximo 50.' })
  limit: number = 10;

  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 100,
    description: 'Busca por código, nome ou localização, sem diferenciar maiúsculas e minúsculas.',
  })
  @Transform(trimString)
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsString({ message: 'A busca deve ser um texto.' })
  @MinLength(1, { message: 'A busca deve conter pelo menos 1 caractere.' })
  @MaxLength(100, { message: 'A busca deve ter no máximo 100 caracteres.' })
  q?: string;

  @ApiPropertyOptional({ enum: ResourceType, enumName: 'ResourceType', description: 'Filtra o tipo de recurso.' })
  @Transform(trimString)
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(ResourceType, { message: 'O tipo deve ser ROOM ou EQUIPMENT.' })
  type?: ResourceType;

  @ApiPropertyOptional({ type: Boolean, description: 'Use true para ativos ou false para inativos. Se omitido, retorna ambos.' })
  @Transform(parseBooleanQuery)
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsBoolean({ message: 'O filtro ativo deve ser true ou false.' })
  active?: boolean;
}
