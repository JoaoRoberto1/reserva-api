import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../src/database/prisma.service';
import { Prisma } from '../../src/generated/prisma/client';
import { CreateReservationDto } from '../../src/reservations/dto/create-reservation.dto';
import { ReservationsService } from '../../src/reservations/reservations.service';
import { AuthenticatedUser } from '../../src/auth/current-user.decorator';

const actor: AuthenticatedUser = {
  id: randomUUID(), name: 'Roberto Felix', email: 'roberto@example.test', role: 'USER',
};

function futureReservation(): CreateReservationDto {
  const startsAt = Date.now() + 48 * 60 * 60 * 1000;
  return {
    resourceId: randomUUID(),
    title: 'Planejamento da equipe',
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(startsAt + 60 * 60 * 1000).toISOString(),
  };
}

test('criação traduz exclusão PostgreSQL dentro do adaptador Prisma em conflito 409', async () => {
  const databaseError = new Prisma.PrismaClientKnownRequestError(
    'INSERT INTO reservations: SQLSTATE 23P01 violates reservations_no_overlap',
    {
      code: 'P2039',
      clientVersion: '7.10.1',
      meta: { driverAdapterError: { cause: { originalCode: '23P01' } } },
    },
  );
  let transactionCalls = 0;
  const module = await Test.createTestingModule({
    providers: [ReservationsService, {
      provide: PrismaService,
      useValue: { $transaction: async () => { transactionCalls += 1; throw databaseError; } },
    }],
  }).compile();

  try {
    await assert.rejects(module.get(ReservationsService).create(futureReservation(), actor), (error: unknown) => {
      assert.ok(error instanceof ConflictException);
      assert.equal(error.getStatus(), 409);
      assert.deepEqual(error.getResponse(), {
        statusCode: 409,
        error: 'Conflict',
        message: 'Este recurso já possui uma reserva confirmada nesse intervalo.',
      });
      assert.doesNotMatch(JSON.stringify(error.getResponse()), /SQLSTATE|23P01|P2039|Prisma|INSERT|reservations_no_overlap/);
      return true;
    });
    assert.equal(transactionCalls, 1);
  } finally {
    await module.close();
  }
});

test('criação preserva erros que não representam conflito de horário', async () => {
  const databaseError = new Error('Database connection failed');
  const module = await Test.createTestingModule({
    providers: [ReservationsService, {
      provide: PrismaService,
      useValue: { $transaction: async () => { throw databaseError; } },
    }],
  }).compile();

  try {
    await assert.rejects(module.get(ReservationsService).create(futureReservation(), actor), (error: unknown) => {
      assert.equal(error, databaseError);
      return true;
    });
  } finally {
    await module.close();
  }
});
