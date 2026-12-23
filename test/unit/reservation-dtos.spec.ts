import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ClassConstructor, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateReservationDto } from '../../src/reservations/dto/create-reservation.dto';
import { ListReservationsQueryDto } from '../../src/reservations/dto/list-reservations-query.dto';
import { ReservationWindowDto } from '../../src/reservations/dto/reservation-window.dto';

const reservation = {
  resourceId: randomUUID(),
  title: 'Planejamento da equipe',
  requesterName: 'Roberto Felix',
  startsAt: '2028-02-29T09:00:00.000Z',
  endsAt: '2028-02-29T10:00:00.000Z',
};

async function inspect<T extends object>(dto: ClassConstructor<T>, input: object) {
  const value = plainToInstance(dto, input);
  const errors = await validate(value, { whitelist: true, forbidNonWhitelisted: true });
  return { value, errors: errors.map((error) => error.property) };
}

test('reserva normaliza título e solicitante sem alterar os instantes informados', async () => {
  const { value, errors } = await inspect(CreateReservationDto, {
    ...reservation, title: `  ${reservation.title}  `, requesterName: `  ${reservation.requesterName}  `,
  });
  assert.deepEqual(errors, []);
  assert.equal(value.title, reservation.title);
  assert.equal(value.requesterName, reservation.requesterName);
  assert.equal(value.startsAt, reservation.startsAt);
  assert.equal(value.endsAt, reservation.endsAt);
});

test('reserva exige todos os campos e rejeita null', async () => {
  for (const field of Object.keys(reservation)) {
    const missing: Record<string, unknown> = { ...reservation };
    delete missing[field];
    assert.ok((await inspect(CreateReservationDto, missing)).errors.includes(field), field);
    assert.ok((await inspect(CreateReservationDto, { ...reservation, [field]: null })).errors.includes(field), field);
  }
});

test('reserva valida UUID e comprimentos depois da normalização', async () => {
  for (const [field, invalidValues] of [
    ['resourceId', ['not-a-uuid', '', 123]],
    ['title', ['  ', 'ab', 'a'.repeat(121), false]],
    ['requesterName', ['  ', 'ab', 'a'.repeat(101), {}]],
  ] as const) {
    for (const value of invalidValues) {
      assert.ok((await inspect(CreateReservationDto, { ...reservation, [field]: value })).errors.includes(field), `${field}: ${String(value)}`);
    }
  }
  assert.deepEqual((await inspect(CreateReservationDto, {
    ...reservation, title: 'a'.repeat(120), requesterName: 'a'.repeat(100),
  })).errors, []);
});

test('reserva não permite que o cliente defina status ou cancelamento', async () => {
  for (const [field, value] of [['status', 'CONFIRMED'], ['status', 'UNKNOWN'], ['cancelledAt', null], ['id', randomUUID()], ['unknown', true]]) {
    assert.ok((await inspect(CreateReservationDto, { ...reservation, [String(field)]: value })).errors.includes(String(field)), String(field));
  }
});

test('intervalo exige horário com segundos, fuso e no máximo três casas decimais', async () => {
  const valid = ['2028-02-29T09:00:00Z', '2028-02-29T09:00:00.1Z', '2028-02-29T09:00:00.12Z', '2028-02-29T06:00:00.123-03:00', '2028-02-29T11:00:00+02:00'];
  for (const startsAt of valid) {
    assert.deepEqual((await inspect(ReservationWindowDto, { startsAt, endsAt: reservation.endsAt })).errors, [], startsAt);
  }
  const invalid = ['', '2028-02-29', '2028-02-29T09:00Z', '2028-02-29T09:00:00', '2028-02-29 09:00:00Z', '2028-02-29T09:00:00.1234Z', '2028-02-29T09:00:00-0300', ' 2028-02-29T09:00:00Z ', 123, null];
  for (const field of ['startsAt', 'endsAt']) {
    for (const value of invalid) {
      assert.ok((await inspect(ReservationWindowDto, { startsAt: reservation.startsAt, endsAt: reservation.endsAt, [field]: value })).errors.includes(field), `${field}: ${String(value)}`);
    }
  }
});

test('consulta de reservas tem padrões e aceita filtros e limites válidos', async () => {
  const defaults = await inspect(ListReservationsQueryDto, {});
  assert.deepEqual(defaults.errors, []);
  assert.equal(defaults.value.page, 1);
  assert.equal(defaults.value.limit, 10);
  for (const status of ['CONFIRMED', 'CANCELLED']) {
    const { value, errors } = await inspect(ListReservationsQueryDto, {
      resourceId: reservation.resourceId, status, page: '1000000', limit: '50',
    });
    assert.deepEqual(errors, []);
    assert.equal(value.page, 1_000_000);
    assert.equal(value.limit, 50);
    assert.equal(value.status, status);
    assert.equal(value.resourceId, reservation.resourceId);
  }
});

test('consulta rejeita paginação permissiva, filtros inválidos e campos extras', async () => {
  for (const page of ['0', '-1', '1000001', '1.5', '1e2', 'abc', '', null, ['1', '2']]) {
    assert.ok((await inspect(ListReservationsQueryDto, { page })).errors.includes('page'), JSON.stringify(page));
  }
  for (const limit of ['0', '51', '1.5', 'abc', null]) {
    assert.ok((await inspect(ListReservationsQueryDto, { limit })).errors.includes('limit'), JSON.stringify(limit));
  }
  for (const status of ['confirmed', 'UNKNOWN', '', null, ['CONFIRMED', 'CANCELLED']]) {
    assert.ok((await inspect(ListReservationsQueryDto, { status })).errors.includes('status'), JSON.stringify(status));
  }
  for (const resourceId of ['invalid', '', null]) {
    assert.ok((await inspect(ListReservationsQueryDto, { resourceId })).errors.includes('resourceId'), String(resourceId));
  }
  assert.ok((await inspect(ListReservationsQueryDto, { unknown: true })).errors.includes('unknown'));
});
