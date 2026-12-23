import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ResourceType } from '../../generated/prisma/client';
import { normalizeCode, trimString } from './resource-transforms';

export class CreateResourceDto {
  @ApiProperty({
    description: 'Código único do recurso. Espaços externos são removidos e letras são convertidas para maiúsculas.',
    example: 'SALA-01',
    minLength: 2,
    maxLength: 32,
    pattern: '^[A-Z0-9][A-Z0-9_-]{1,31}$',
  })
  @Transform(normalizeCode)
  @IsString({ message: 'O código deve ser um texto.' })
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,31}$/, {
    message: 'O código deve ter entre 2 e 32 caracteres, começar com letra ou número e conter somente letras, números, hífen ou sublinhado.',
  })
  code!: string;

  @ApiProperty({ example: 'Sala de reunião principal', minLength: 3, maxLength: 100 })
  @Transform(trimString)
  @IsString({ message: 'O nome deve ser um texto.' })
  @MinLength(3, { message: 'O nome deve ter pelo menos 3 caracteres.' })
  @MaxLength(100, { message: 'O nome deve ter no máximo 100 caracteres.' })
  name!: string;

  @ApiProperty({ enum: ResourceType, enumName: 'ResourceType', example: ResourceType.ROOM })
  @Transform(trimString)
  @IsEnum(ResourceType, { message: 'O tipo deve ser ROOM ou EQUIPMENT.' })
  type!: ResourceType;

  @ApiProperty({ example: 'Fortaleza · 2º andar', minLength: 2, maxLength: 120 })
  @Transform(trimString)
  @IsString({ message: 'A localização deve ser um texto.' })
  @MinLength(2, { message: 'A localização deve ter pelo menos 2 caracteres.' })
  @MaxLength(120, { message: 'A localização deve ter no máximo 120 caracteres.' })
  location!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Sala com capacidade para 8 pessoas, TV e videoconferência.',
    maxLength: 1000,
    description: 'Informações complementares. Aceita null para deixar o recurso sem descrição.',
  })
  @Transform(trimString)
  @IsOptional()
  @IsString({ message: 'A descrição deve ser um texto ou null.' })
  @MaxLength(1000, { message: 'A descrição deve ter no máximo 1000 caracteres.' })
  description?: string | null;

  @ApiPropertyOptional({ example: true, default: true, description: 'Indica se o recurso está ativo.' })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsBoolean({ message: 'O status ativo deve ser true ou false.' })
  active?: boolean;
}
