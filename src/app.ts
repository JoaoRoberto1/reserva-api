import 'reflect-metadata';
import 'dotenv/config';
import { INestApplication, NestApplicationOptions, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

export async function createApp(options: NestApplicationOptions = {}): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, options);
  app.use(helmet());
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
  }));

  const config = new DocumentBuilder()
    .setTitle('Reserva API')
    .setDescription('API para reservas de salas e equipamentos com autenticação. Cadastre uma conta ou faça login e use Authorize para informar o accessToken. Usuários gerenciam suas próprias reservas; administradores também gerenciam recursos e acessam todas as reservas. Datas exigem fuso horário e são retornadas em UTC. O PostgreSQL impede reservas confirmadas sobrepostas. Demonstração local.')
    .setVersion('0.3.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Cole somente o accessToken retornado pelo login ou cadastro. Validade: 15 minutos.' })
    .addTag('Autenticação', 'Cadastro, login e consulta do usuário autenticado.')
    .addTag('Recursos', 'Cadastro e consulta de salas e equipamentos.')
    .addTag('Disponibilidade', 'Consulta de períodos livres por recurso, sem bloquear o horário.')
    .addTag('Reservas', 'Criação, consulta e cancelamento de reservas.')
    .addTag('Status', 'Disponibilidade da aplicação e do PostgreSQL.')
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config), {
    jsonDocumentUrl: '/docs-json',
    customSiteTitle: 'Reserva API — Documentação',
    swaggerOptions: { defaultModelsExpandDepth: 0, displayRequestDuration: true, persistAuthorization: false },
  });
  return app;
}
