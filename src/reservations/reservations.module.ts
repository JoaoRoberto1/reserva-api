import { Module } from '@nestjs/common';
import { AvailabilityController } from './availability.controller';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';

@Module({
  controllers: [ReservationsController, AvailabilityController],
  providers: [ReservationsService],
})
export class ReservationsModule {}
