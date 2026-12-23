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
    .setDescription('API para reservas de salas e equipamentos. Etapa 1: cadastro e consulta de recursos. Demonstração local; reservas e autenticação serão implementadas nas próximas etapas.')
    .setVersion('0.1.0')
    .addTag('Recursos', 'Salas e equipamentos disponíveis para futuras reservas.')
    .addTag('Status', 'Disponibilidade da aplicação e do PostgreSQL.')
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config), {
    jsonDocumentUrl: '/docs-json',
    customSiteTitle: 'Reserva API — Documentação',
    swaggerOptions: { defaultModelsExpandDepth: 0, displayRequestDuration: true },
  });
  return app;
}
