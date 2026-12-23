import { JwtModuleOptions } from '@nestjs/jwt';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const JWT_ISSUER = 'reserva-api';
export const JWT_AUDIENCE = 'reserva-api';

export function getJwtOptions(): JwtModuleOptions {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 32 || /change[\s_-]*me|replace[\s_-]*me|troque|substitua|placeholder|your[\s_-]*secret/i.test(secret)) {
    throw new Error('Configure JWT_SECRET com um segredo aleatório de pelo menos 32 caracteres no arquivo .env.');
  }
  return {
    secret,
    signOptions: {
      algorithm: 'HS256',
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    },
    verifyOptions: {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    },
  };
}
