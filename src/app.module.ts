import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';
import { ResourcesModule } from './resources/resources.module';
import { ReservationsModule } from './reservations/reservations.module';
import { AuthModule } from './auth/auth.module';

@Module({ imports: [DatabaseModule, AuthModule, ResourcesModule, ReservationsModule], controllers: [HealthController] })
export class AppModule {}
