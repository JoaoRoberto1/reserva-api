import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import { PrismaService } from '../database/prisma.service';
import { Prisma, UserRole } from '../generated/prisma/client';
import { AuthenticatedUser } from './current-user.decorator';
import { AuthResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ACCESS_TOKEN_TTL_SECONDS, JWT_AUDIENCE, JWT_ISSUER } from './jwt.config';
import { PasswordService } from './password.service';

const publicUserSelect = { id: true, name: true, email: true, role: true } as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly passwords: PasswordService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const passwordHash = await this.passwords.hash(dto.password);
    let user: AuthenticatedUser;
    try {
      user = await this.prisma.user.create({
        data: { name: dto.name, email: dto.email, passwordHash, role: UserRole.USER },
        select: publicUserSelect,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Já existe uma conta com esse e-mail.');
      }
      throw error;
    }
    return this.createSession(user);
  }

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      await this.passwords.verifyUnknownUser(dto.password);
      throw this.invalidCredentials();
    }
    const matches = await this.passwords.verify(user.passwordHash, dto.password);
    if (!matches || !user.active) throw this.invalidCredentials();
    return this.createSession({ id: user.id, name: user.name, email: user.email, role: user.role });
  }

  async authenticate(accessToken: string): Promise<AuthenticatedUser> {
    let payload: Record<string, unknown>;
    try {
      payload = await this.jwt.verifyAsync<Record<string, unknown>>(accessToken, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string' || !isUUID(payload.sub) || !Number.isSafeInteger(payload.exp)) {
        throw new Error('Invalid access token claims.');
      }
    } catch {
      throw new UnauthorizedException('Token inválido ou expirado.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub as string },
      select: { ...publicUserSelect, active: true },
    });
    if (!user || !user.active) throw new UnauthorizedException('Token inválido ou expirado.');
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  private async createSession(user: AuthenticatedUser): Promise<AuthResponseDto> {
    return {
      accessToken: await this.jwt.signAsync({ sub: user.id }),
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user,
    };
  }

  private invalidCredentials(): UnauthorizedException {
    return new UnauthorizedException('E-mail ou senha inválidos.');
  }
}
