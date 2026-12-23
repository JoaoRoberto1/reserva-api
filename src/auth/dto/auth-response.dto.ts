import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client';
import { ACCESS_TOKEN_TTL_SECONDS } from '../jwt.config';

export class UserResponseDto {
  @ApiProperty({ format: 'uuid', example: '8761dd2e-fad4-4a82-8a1f-c3203104fcb0' })
  id!: string;

  @ApiProperty({ example: 'Marina Costa' })
  name!: string;

  @ApiProperty({ format: 'email', example: 'marina@example.com' })
  email!: string;

  @ApiProperty({ enum: UserRole, enumName: 'UserRole', example: UserRole.USER })
  role!: UserRole;
}

export class AuthResponseDto {
  @ApiProperty({ description: 'Token de acesso. Envie em Authorization: Bearer <accessToken> nas rotas protegidas.' })
  accessToken!: string;

  @ApiProperty({ enum: ['Bearer'], example: 'Bearer' })
  tokenType!: 'Bearer';

  @ApiProperty({ example: ACCESS_TOKEN_TTL_SECONDS, description: 'Validade do token em segundos.' })
  expiresIn!: number;

  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;
}
