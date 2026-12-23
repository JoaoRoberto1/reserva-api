import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';
import { ResourcesModule } from './resources/resources.module';
import { ReservationsModule } from './reservations/reservations.module';

@Module({ imports: [DatabaseModule, ResourcesModule, ReservationsModule], controllers: [HealthController] })
export class AppModule {}
