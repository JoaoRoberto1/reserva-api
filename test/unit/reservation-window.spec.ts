import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { parseReservationWindow } from '../../src/reservations/reservation-window';

const now = new Date('2027-01-01T00:00:00.000Z');

test('intervalo aceita ano bissexto e converte fusos equivalentes para o mesmo instante', () => {
  const utc = parseReservationWindow('2028-02-29T09:00:00Z', '2028-02-29T10:00:00Z', now);
  const offset = parseReservationWindow('2028-02-29T06:00:00-03:00', '2028-02-29T12:00:00+02:00', now);
  assert.deepEqual(offset, utc);
  assert.equal(utc.startsAt.toISOString(), '2028-02-29T09:00:00.000Z');
  assert.equal(utc.endsAt.toISOString(), '2028-02-29T10:00:00.000Z');
});

test('intervalo preserva milissegundos e aceita duração de um milissegundo', () => {
  const parsed = parseReservationWindow('2028-02-29T09:00:00.123Z', '2028-02-29T09:00:00.124Z', now);
  assert.equal(parsed.endsAt.getTime() - parsed.startsAt.getTime(), 1);
});

test('intervalo rejeita datas inexistentes, horário inválido e precisão excedente', () => {
  for (const value of [
    '2027-02-29T09:00:00Z', '2028-02-30T09:00:00Z', '2028-04-31T09:00:00Z',
    '2028-00-10T09:00:00Z', '2028-13-10T09:00:00Z', '2028-01-00T09:00:00Z',
    '2028-02-29T24:00:00Z', '2028-02-29T09:60:00Z', '2028-02-29T09:00:60Z',
    '2028-02-29T09:00:00+24:00', '2028-02-29T09:00:00+03:60',
    '2028-02-29T09:00:00.1234Z', '2028-02-29T09:00:00', '2028-02-29',
  ]) {
    assert.throws(() => parseReservationWindow(value, '2029-01-01T00:00:00Z', now), BadRequestException, value);
    assert.throws(() => parseReservationWindow('2027-01-02T00:00:00Z', value, now), BadRequestException, value);
  }
});

test('intervalo exige início estritamente futuro e término posterior ao início', () => {
  for (const [startsAt, endsAt] of [
    ['2026-12-31T23:59:59Z', '2027-01-02T00:00:00Z'],
    ['2027-01-01T00:00:00Z', '2027-01-02T00:00:00Z'],
    ['2027-01-02T00:00:00Z', '2027-01-02T00:00:00Z'],
    ['2027-01-02T01:00:00Z', '2027-01-02T00:00:00Z'],
    ['2027-01-02T01:00:00-03:00', '2027-01-02T03:00:00Z'],
  ]) {
    assert.throws(() => parseReservationWindow(startsAt, endsAt, now), BadRequestException, `${startsAt} — ${endsAt}`);
  }
  assert.equal(parseReservationWindow('2027-01-01T00:00:00.001Z', '2027-01-01T00:00:00.002Z', now).startsAt.getTime(), now.getTime() + 1);
});
