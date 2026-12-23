import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength, NotContains } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'Marina Costa', minLength: 3, maxLength: 100 })
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString({ message: 'O nome deve ser um texto.' })
  @NotContains('\u0000', { message: 'O nome não pode conter caracteres nulos.' })
  @MinLength(3, { message: 'O nome deve ter pelo menos 3 caracteres.' })
  @MaxLength(100, { message: 'O nome deve ter no máximo 100 caracteres.' })
  name!: string;

  @ApiProperty({ example: 'marina@example.com', format: 'email', maxLength: 254, description: 'Espaços externos são removidos e o e-mail é convertido para minúsculas.' })
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsString({ message: 'O e-mail deve ser um texto.' })
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(254, { message: 'O e-mail deve ter no máximo 254 caracteres.' })
  email!: string;

  @ApiProperty({ example: 'Minha senha de exemplo 2026!', format: 'password', writeOnly: true, minLength: 12, maxLength: 128, description: 'A senha é preservada exatamente como enviada, incluindo espaços.' })
  @IsString({ message: 'A senha deve ser um texto.' })
  @MinLength(12, { message: 'A senha deve ter pelo menos 12 caracteres.' })
  @MaxLength(128, { message: 'A senha deve ter no máximo 128 caracteres.' })
  password!: string;
}
