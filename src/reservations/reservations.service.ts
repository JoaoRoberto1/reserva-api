import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ReservationStatus } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AvailabilityResponseDto } from './dto/availability-response.dto';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { ListReservationsQueryDto } from './dto/list-reservations-query.dto';
import { PaginatedReservationsResponseDto, ReservationResponseDto } from './dto/reservation-response.dto';
import { ReservationWindowDto } from './dto/reservation-window.dto';
import { parseReservationWindow } from './reservation-window';

const overlapMessage = 'Este recurso já possui uma reserva confirmada nesse intervalo.';

/** Prisma preserves PostgreSQL errors inside the driver adapter metadata. */
function isExclusionViolation(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== 'object' || depth > 5) return false;
  const details = error as Record<string, unknown>;
  if (details.code === '23P01' || details.originalCode === '23P01') return true;
  return ['cause', 'meta', 'driverAdapterError'].some((key) => isExclusionViolation(details[key], depth + 1));
}

@Injectable()
export class ReservationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateReservationDto): Promise<ReservationResponseDto> {
    parseReservationWindow(dto.startsAt, dto.endsAt);

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Serialize booking and activation changes for this resource only.
        // The exclusion constraint also protects writes made outside this API.
        const [resource] = await tx.$queryRaw<Array<{ id: string; active: boolean }>>`
          SELECT "id", "active" FROM "resources"
          WHERE "id" = ${dto.resourceId}::uuid FOR NO KEY UPDATE
        `;
        if (!resource) throw new NotFoundException('Recurso não encontrado.');
        if (!resource.active) throw new ConflictException('Este recurso está inativo e não aceita novas reservas.');

        // Recheck after acquiring the lock: waiting must not allow a past start.
        const window = parseReservationWindow(dto.startsAt, dto.endsAt);
        const overlap = await tx.reservation.findFirst({
          where: this.overlapFilter(dto.resourceId, window),
          select: { id: true },
        });
        if (overlap) throw new ConflictException(overlapMessage);

        return tx.reservation.create({
          data: {
            resourceId: dto.resourceId,
            title: dto.title,
            requesterName: dto.requesterName,
            ...window,
          },
        });
      }, { maxWait: 10_000, timeout: 10_000 });
    } catch (error: unknown) {
      if (isExclusionViolation(error)) throw new ConflictException(overlapMessage);
      throw error;
    }
  }

  async findAll(query: ListReservationsQueryDto): Promise<PaginatedReservationsResponseDto> {
    const { page, limit, resourceId, status } = query;
    const where: Prisma.ReservationWhereInput = {
      ...(resourceId !== undefined ? { resourceId } : {}),
      ...(status !== undefined ? { status } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.reservation.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.reservation.count({ where }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string): Promise<ReservationResponseDto> {
    const reservation = await this.prisma.reservation.findUnique({ where: { id } });
    if (!reservation) throw new NotFoundException('Reserva não encontrada.');
    return reservation;
  }

  async cancel(id: string): Promise<ReservationResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      // Lock before reading status so simultaneous cancellations share one result.
      await tx.$queryRaw`SELECT "id" FROM "reservations" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const reservation = await tx.reservation.findUnique({ where: { id } });
      if (!reservation) throw new NotFoundException('Reserva não encontrada.');
      if (reservation.status === ReservationStatus.CANCELLED) return reservation;

      const cancelledAt = new Date();
      if (reservation.startsAt.getTime() <= cancelledAt.getTime()) {
        throw new ConflictException('Uma reserva já iniciada não pode ser cancelada.');
      }
      return tx.reservation.update({
        where: { id },
        data: { status: ReservationStatus.CANCELLED, cancelledAt },
      });
    }, { maxWait: 10_000, timeout: 10_000 });
  }

  async availability(resourceId: string, query: ReservationWindowDto): Promise<AvailabilityResponseDto> {
    const window = parseReservationWindow(query.startsAt, query.endsAt);
    const resource = await this.prisma.resource.findUnique({ where: { id: resourceId }, select: { active: true } });
    if (!resource) throw new NotFoundException('Recurso não encontrado.');
    if (!resource.active) return { resourceId, ...window, available: false, reason: 'RESOURCE_INACTIVE' };

    const overlap = await this.prisma.reservation.findFirst({
      where: this.overlapFilter(resourceId, window),
      select: { id: true },
    });
    return { resourceId, ...window, available: !overlap, reason: overlap ? 'OVERLAP' : 'AVAILABLE' };
  }

  private overlapFilter(
    resourceId: string,
    window: { startsAt: Date; endsAt: Date },
  ): Prisma.ReservationWhereInput {
    return {
      resourceId,
      status: ReservationStatus.CONFIRMED,
      startsAt: { lt: window.endsAt },
      endsAt: { gt: window.startsAt },
    };
  }
}
