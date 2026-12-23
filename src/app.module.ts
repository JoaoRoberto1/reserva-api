import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';
import { ResourcesModule } from './resources/resources.module';

@Module({ imports: [DatabaseModule, ResourcesModule], controllers: [HealthController] })
export class AppModule {}
