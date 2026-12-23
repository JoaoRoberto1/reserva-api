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
    .setDescription('API para reservas de salas e equipamentos. Consulte recursos e disponibilidade, crie reservas e cancele antes do início. Datas exigem fuso horário e são retornadas em UTC. O PostgreSQL impede reservas confirmadas sobrepostas, inclusive em requisições simultâneas. Demonstração local; autenticação e permissões ficam para uma próxima etapa.')
    .setVersion('0.2.0')
    .addTag('Recursos', 'Cadastro e consulta de salas e equipamentos.')
    .addTag('Disponibilidade', 'Consulta de períodos livres por recurso, sem bloquear o horário.')
    .addTag('Reservas', 'Criação, consulta e cancelamento de reservas.')
    .addTag('Status', 'Disponibilidade da aplicação e do PostgreSQL.')
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config), {
    jsonDocumentUrl: '/docs-json',
    customSiteTitle: 'Reserva API — Documentação',
    swaggerOptions: { defaultModelsExpandDepth: 0, displayRequestDuration: true },
  });
  return app;
}
