import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PasswordService } from '../../src/auth/password.service';
import { PrismaService } from '../../src/database/prisma.service';
import { UserRole } from '../../src/generated/prisma/client';

export const testPassword = 'Reserva-test-only-2026!';

/** Use real users and signed tokens without consuming the public login limiter. */
export async function createIdentity(app: INestApplication, role: UserRole = UserRole.USER, name = 'Roberto Felix') {
  const user = await app.get(PrismaService).user.create({
    data: {
      name,
      email: `e2e-${randomUUID()}@example.test`,
      passwordHash: await app.get(PasswordService).hash(testPassword),
      role,
    },
  });
  const token = await app.get(JwtService).signAsync({ sub: user.id });
  return { user, token, api: request.agent(app.getHttpServer()).set('Authorization', `Bearer ${token}`) };
}
