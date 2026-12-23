import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { AuthenticatedUser, CurrentUser } from './current-user.decorator';
import { AuthResponseDto, UserResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { Public } from './public.decorator';

@ApiTags('Autenticação')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Criar uma conta', description: 'Cadastra um usuário com perfil USER e retorna um token válido por 15 minutos. Não aceita perfil administrativo no corpo. Limite de 5 requisições por minuto e IP.' })
  @ApiCreatedResponse({ description: 'Conta criada e token emitido.', type: AuthResponseDto })
  @ApiBadRequestResponse({ description: 'Campos inválidos ou não reconhecidos.' })
  @ApiConflictResponse({ description: 'E-mail já cadastrado.' })
  @ApiTooManyRequestsResponse({ description: 'Limite de cadastros atingido. Consulte Retry-After.' })
  register(@Body() dto: RegisterDto): Promise<AuthResponseDto> {
    return this.auth.register(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Entrar na conta', description: 'Retorna um token válido por 15 minutos. Contas inativas e credenciais inválidas retornam a mesma mensagem. Limite de 10 requisições por minuto e IP.' })
  @ApiOkResponse({ description: 'Login realizado.', type: AuthResponseDto })
  @ApiBadRequestResponse({ description: 'Campos inválidos ou não reconhecidos.' })
  @ApiUnauthorizedResponse({ description: 'E-mail ou senha inválidos.' })
  @ApiTooManyRequestsResponse({ description: 'Limite de tentativas atingido. Consulte Retry-After.' })
  login(@Body() dto: LoginDto): Promise<AuthResponseDto> {
    return this.auth.login(dto);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consultar a conta autenticada', description: 'Retorna os dados e o perfil atuais da conta. O token não substitui a consulta de permissões no banco.' })
  @ApiOkResponse({ description: 'Conta autenticada.', type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido, expirado ou conta inativa.' })
  me(@CurrentUser() user: AuthenticatedUser): UserResponseDto {
    return user;
  }
}
