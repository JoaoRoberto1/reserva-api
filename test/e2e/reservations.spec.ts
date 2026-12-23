import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { Pool } from 'pg';
import { createApp } from '../../src/app';
import { PrismaService } from '../../src/database/prisma.service';
import { UserRole } from '../../src/generated/prisma/client';
import { createIdentity } from '../support/auth-fixture';

const testDatabaseUrl =
  'postgresql://reserva_test:reserva_test_local@127.0.0.1:55433/reserva_test?schema=public';
const hour = 60 * 60 * 1000;

test('API de reservas e proteção de concorrência com PostgreSQL real', { timeout: 120_000 }, async (suite) => {
  assert.equal(process.env.DATABASE_URL, testDatabaseUrl, 'Execute npm run test:e2e para usar somente o banco descartável.');

  const app = await createApp({ logger: false });
  const prisma = app.get(PrismaService);
  const pool = new Pool({ connectionString: testDatabaseUrl, max: 4 });
  const createdResourceIds = new Set<string>();
  let adminId = '';
  const prefix = `R${randomBytes(4).toString('hex').toUpperCase()}`;
  const baseTime = Math.ceil((Date.now() + 48 * hour) / hour) * hour;
  const window = (start = 0, end = 1) => ({
    startsAt: new Date(baseTime + start * hour).toISOString(),
    endsAt: new Date(baseTime + end * hour).toISOString(),
  });

  try {
    await app.init();
    const identity = await createIdentity(app, UserRole.ADMIN);
    adminId = identity.user.id;
    const api = identity.api;
    let resourceSequence = 0;
    async function createResource(active = true) {
      resourceSequence += 1;
      const response = await api.post('/api/v1/resources').send({
        code: `${prefix}-${resourceSequence}`, name: `${prefix} Sala ${resourceSequence}`,
        type: 'ROOM', location: 'Andar de testes', active,
      });
      if (response.status === 201) createdResourceIds.add(response.body.id);
      assert.equal(response.status, 201, JSON.stringify(response.body));
      return response.body.id as string;
    }
    const payload = (resourceId: string, start = 0, end = 1) => ({
      resourceId, title: 'Planejamento de projeto', ...window(start, end),
    });
    async function reserve(resourceId: string, start = 0, end = 1) {
      const response = await api.post('/api/v1/reservations').send(payload(resourceId, start, end));
      assert.equal(response.status, 201, JSON.stringify(response.body));
      return response.body;
    }
    async function directInsert(resourceId: string, start: string, end: string, status = 'CONFIRMED', cancelledAt: string | null = null) {
      return pool.query(
        `INSERT INTO "reservations"
          ("id", "resourceId", "title", "requesterName", "startsAt", "endsAt", "status", "cancelledAt", "updatedAt")
         VALUES ($1::uuid, $2::uuid, $3, $4, $5::timestamptz, $6::timestamptz, $7::"ReservationStatus", $8::timestamptz, CURRENT_TIMESTAMP)
         RETURNING "id"`,
        [randomUUID(), resourceId, 'Reserva inserida diretamente', 'Teste de banco', start, end, status, cancelledAt],
      );
    }

    await suite.test('POST cria reserva confirmada, normaliza textos e persiste datas UTC', async () => {
      const resourceId = await createResource();
      const response = await api.post('/api/v1/reservations').send({
        ...payload(resourceId), title: '  Planejamento de projeto  ',
      });
      assert.equal(response.status, 201, JSON.stringify(response.body));
      assert.match(response.body.id, /^[0-9a-f-]{36}$/i);
      assert.equal(response.body.title, 'Planejamento de projeto');
      assert.equal(response.body.requesterName, 'Roberto Felix');
      assert.equal(response.body.ownerId, adminId);
      assert.equal(response.body.status, 'CONFIRMED');
      assert.equal(response.body.cancelledAt, null);
      assert.equal(response.body.startsAt, window().startsAt);
      assert.equal(response.body.endsAt, window().endsAt);
      const persisted = await prisma.reservation.findUniqueOrThrow({ where: { id: response.body.id } });
      assert.equal(persisted.resourceId, resourceId);
      assert.equal(persisted.startsAt.toISOString(), window().startsAt);
      const detail = await api.get(`/api/v1/reservations/${response.body.id}`).expect(200);
      assert.deepEqual(detail.body, response.body);
    });

    await suite.test('disponibilidade identifica horário livre, ocupado e limites adjacentes', async () => {
      const resourceId = await createResource();
      const free = await api.get(`/api/v1/resources/${resourceId}/availability`).query(window()).expect(200);
      assert.deepEqual(free.body, { resourceId, ...window(), available: true, reason: 'AVAILABLE' });
      await reserve(resourceId);
      const occupied = await api.get(`/api/v1/resources/${resourceId}/availability`).query(window()).expect(200);
      assert.equal(occupied.body.available, false);
      assert.equal(occupied.body.reason, 'OVERLAP');
      for (const period of [window(-1, 0), window(1, 2)]) {
        const adjacent = await api.get(`/api/v1/resources/${resourceId}/availability`).query(period).expect(200);
        assert.equal(adjacent.body.available, true);
        assert.equal(adjacent.body.reason, 'AVAILABLE');
      }
    });

    await suite.test('sobreposição parcial, contida e envolvente retorna 409 sem expor detalhes internos', async () => {
      const resourceId = await createResource();
      await reserve(resourceId, 2, 4);
      for (const [start, end] of [[1, 3], [3, 5], [2.5, 3.5], [1, 5], [2, 4]]) {
        const response = await api.post('/api/v1/reservations').send(payload(resourceId, start, end));
        assert.equal(response.status, 409, JSON.stringify(response.body));
        assert.doesNotMatch(JSON.stringify(response.body), /PrismaClient|P2004|23P01|node_modules|reservations_no_overlap/);
      }
      assert.equal(await prisma.reservation.count({ where: { resourceId } }), 1);
    });

    await suite.test('reservas adjacentes e recursos diferentes permitem o mesmo período', async () => {
      const resourceId = await createResource();
      const otherResourceId = await createResource();
      await reserve(resourceId, 2, 3);
      await reserve(resourceId, 1, 2);
      await reserve(resourceId, 3, 4);
      await reserve(otherResourceId, 2, 3);
      assert.equal(await prisma.reservation.count({ where: { resourceId } }), 3);
    });

    await suite.test('duas solicitações simultâneas iguais geram exatamente um 201 e um 409', async () => {
      const resourceId = await createResource();
      const responses = await Promise.all([
        api.post('/api/v1/reservations').send(payload(resourceId)),
        api.post('/api/v1/reservations').send(payload(resourceId)),
      ]);
      assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
      assert.equal(await prisma.reservation.count({ where: { resourceId, status: 'CONFIRMED' } }), 1);
    });

    await suite.test('duas solicitações simultâneas parcialmente sobrepostas geram um 201 e um 409', async () => {
      const resourceId = await createResource();
      const responses = await Promise.all([
        api.post('/api/v1/reservations').send(payload(resourceId, 0, 2)),
        api.post('/api/v1/reservations').send(payload(resourceId, 1, 3)),
      ]);
      assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
      assert.equal(await prisma.reservation.count({ where: { resourceId } }), 1);
    });

    await suite.test('cancelamento é idempotente, mantém histórico e libera o horário', async () => {
      const resourceId = await createResource();
      const reservation = await reserve(resourceId);
      const cancelled = await api.post(`/api/v1/reservations/${reservation.id}/cancel`).expect(200);
      assert.equal(cancelled.body.status, 'CANCELLED');
      assert.ok(Number.isFinite(Date.parse(cancelled.body.cancelledAt)));
      assert.equal(cancelled.body.id, reservation.id);
      const again = await api.post(`/api/v1/reservations/${reservation.id}/cancel`).expect(200);
      assert.equal(again.body.cancelledAt, cancelled.body.cancelledAt);
      const free = await api.get(`/api/v1/resources/${resourceId}/availability`).query(window()).expect(200);
      assert.equal(free.body.available, true);
      assert.equal(free.body.reason, 'AVAILABLE');
      const replacement = await reserve(resourceId);
      assert.notEqual(replacement.id, reservation.id);
      assert.equal(await prisma.reservation.count({ where: { resourceId } }), 2);
      const persisted = await prisma.reservation.findUniqueOrThrow({ where: { id: reservation.id } });
      assert.equal(persisted.status, 'CANCELLED');
      await prisma.reservation.update({ where: { id: reservation.id }, data: {
        startsAt: new Date(Date.now() - 2 * hour), endsAt: new Date(Date.now() - hour),
      } });
      const afterStart = await api.post(`/api/v1/reservations/${reservation.id}/cancel`).expect(200);
      assert.equal(afterStart.body.cancelledAt, cancelled.body.cancelledAt);
    });

    await suite.test('cancelamentos simultâneos retornam o mesmo estado sem regravar as datas', async () => {
      const resourceId = await createResource();
      const reservation = await reserve(resourceId);
      const responses = await Promise.all([
        api.post(`/api/v1/reservations/${reservation.id}/cancel`),
        api.post(`/api/v1/reservations/${reservation.id}/cancel`),
      ]);
      assert.deepEqual(responses.map((response) => response.status), [200, 200]);
      for (const response of responses) {
        assert.equal(response.body.status, 'CANCELLED');
        assert.equal(response.body.id, reservation.id);
        assert.ok(Number.isFinite(Date.parse(response.body.cancelledAt)));
      }
      assert.equal(responses[0].body.cancelledAt, responses[1].body.cancelledAt);
      assert.equal(responses[0].body.updatedAt, responses[1].body.updatedAt);
      const persisted = await prisma.reservation.findUniqueOrThrow({ where: { id: reservation.id } });
      assert.equal(persisted.cancelledAt?.toISOString(), responses[0].body.cancelledAt);
      assert.equal(persisted.updatedAt.toISOString(), responses[0].body.updatedAt);
      assert.equal(await prisma.reservation.count({ where: { resourceId } }), 1);
    });

    await suite.test('reserva já iniciada não pode ser cancelada', async () => {
      const resourceId = await createResource();
      const reservation = await reserve(resourceId);
      await prisma.reservation.update({ where: { id: reservation.id }, data: {
        startsAt: new Date(Date.now() - hour), endsAt: new Date(Date.now() + hour),
      } });
      await api.post(`/api/v1/reservations/${reservation.id}/cancel`).expect(409);
      const persisted = await prisma.reservation.findUniqueOrThrow({ where: { id: reservation.id } });
      assert.equal(persisted.status, 'CONFIRMED');
      assert.equal(persisted.cancelledAt, null);
    });

    await suite.test('instantes equivalentes com outro fuso também entram em conflito', async () => {
      const resourceId = await createResource();
      await reserve(resourceId);
      const asBrazilOffset = (iso: string) => `${new Date(Date.parse(iso) - 3 * hour).toISOString().slice(0, -1)}-03:00`;
      const period = { startsAt: asBrazilOffset(window().startsAt), endsAt: asBrazilOffset(window().endsAt) };
      await api.post('/api/v1/reservations').send({ ...payload(resourceId), ...period }).expect(409);
      const response = await api.get(`/api/v1/resources/${resourceId}/availability`).query(period).expect(200);
      assert.equal(response.body.startsAt, window().startsAt);
      assert.equal(response.body.endsAt, window().endsAt);
      assert.equal(response.body.reason, 'OVERLAP');
    });

    await suite.test('recurso inativo não recebe reservas e informa indisponibilidade', async () => {
      const resourceId = await createResource(false);
      await api.post('/api/v1/reservations').send(payload(resourceId)).expect(409);
      const response = await api.get(`/api/v1/resources/${resourceId}/availability`).query(window()).expect(200);
      assert.equal(response.body.available, false);
      assert.equal(response.body.reason, 'RESOURCE_INACTIVE');
      assert.equal(await prisma.reservation.count({ where: { resourceId } }), 0);
    });

    await suite.test('inativação preserva a reserva existente e bloqueia novas reservas', async () => {
      const resourceId = await createResource();
      const reservation = await reserve(resourceId);
      await api.patch(`/api/v1/resources/${resourceId}`).send({ active: false }).expect(200);
      const existing = await api.get(`/api/v1/reservations/${reservation.id}`).expect(200);
      assert.deepEqual(existing.body, reservation);
      const availability = await api.get(`/api/v1/resources/${resourceId}/availability`).query(window(2, 3)).expect(200);
      assert.equal(availability.body.available, false);
      assert.equal(availability.body.reason, 'RESOURCE_INACTIVE');
      await api.post('/api/v1/reservations').send(payload(resourceId, 2, 3)).expect(409);
      assert.equal(await prisma.reservation.count({ where: { resourceId } }), 1);
      await api.patch(`/api/v1/resources/${resourceId}`).send({ active: true }).expect(200);
      const occupied = await api.get(`/api/v1/resources/${resourceId}/availability`).query(window()).expect(200);
      assert.equal(occupied.body.available, false);
      assert.equal(occupied.body.reason, 'OVERLAP');
    });

    await suite.test('UUIDs inválidos são 400 e recursos ou reservas inexistentes são 404', async () => {
      await api.post('/api/v1/reservations').send(payload(randomUUID())).expect(404);
      await api.post('/api/v1/reservations').send(payload('invalid')).expect(400);
      await api.get(`/api/v1/resources/${randomUUID()}/availability`).query(window()).expect(404);
      await api.get('/api/v1/resources/invalid/availability').query(window()).expect(400);
      await api.get(`/api/v1/reservations/${randomUUID()}`).expect(404);
      await api.get('/api/v1/reservations/invalid').expect(400);
      await api.post(`/api/v1/reservations/${randomUUID()}/cancel`).expect(404);
      await api.post('/api/v1/reservations/invalid/cancel').expect(400);
    });

    await suite.test('POST rejeita campos ausentes, null, status definido pelo cliente e textos inválidos', async () => {
      const resourceId = await createResource();
      const body = payload(resourceId);
      const invalidBodies: object[] = [
        {}, { ...body, title: 'ab' }, { ...body, title: '   ' }, { ...body, title: 'a'.repeat(121) },
        { ...body, requesterName: 'ab' }, { ...body, requesterName: 'a'.repeat(101) },
        { ...body, title: 'Planejamento\u0000da equipe' }, { ...body, requesterName: 'Roberto\u0000Felix' },
        { ...body, status: 'UNKNOWN' }, { ...body, status: 'CANCELLED' },
        { ...body, cancelledAt: null }, { ...body, unknown: true },
        ...Object.keys(body).map((field) => ({ ...body, [field]: null })),
      ];
      for (const invalid of invalidBodies) {
        const response = await api.post('/api/v1/reservations').send(invalid);
        assert.equal(response.status, 400, JSON.stringify({ invalid, response: response.body }));
      }
      assert.equal(await prisma.reservation.count({ where: { resourceId } }), 0);
    });

    await suite.test('criação e disponibilidade rejeitam datas inválidas, passadas ou fora de ordem', async () => {
      const resourceId = await createResource();
      const periods = [
        { startsAt: window().startsAt.slice(0, 10), endsAt: window().endsAt },
        { startsAt: window().startsAt.replace('Z', ''), endsAt: window().endsAt },
        { startsAt: window().startsAt.replace('.000Z', '.0001Z'), endsAt: window().endsAt },
        { startsAt: '2027-02-29T09:00:00Z', endsAt: '2027-03-01T10:00:00Z' },
        { startsAt: window().startsAt, endsAt: '2028-04-31T09:00:00Z' },
        { startsAt: window().startsAt, endsAt: window().startsAt },
        { startsAt: window().endsAt, endsAt: window().startsAt },
        { startsAt: new Date(Date.now() - hour).toISOString(), endsAt: window().endsAt },
      ];
      for (const period of periods) {
        const creation = await api.post('/api/v1/reservations').send({ ...payload(resourceId), ...period });
        assert.equal(creation.status, 400, JSON.stringify({ period, response: creation.body }));
        const availability = await api.get(`/api/v1/resources/${resourceId}/availability`).query(period);
        assert.equal(availability.status, 400, JSON.stringify({ period, response: availability.body }));
      }
      await api.get(`/api/v1/resources/${resourceId}/availability`).expect(400);
      await api.get(`/api/v1/resources/${resourceId}/availability`).query({ ...window(), unknown: true }).expect(400);
    });

    await suite.test('listagem filtra recurso e estado, pagina resultados e informa página vazia', async () => {
      const resourceId = await createResource();
      const first = await reserve(resourceId, 0, 1);
      await reserve(resourceId, 1, 2);
      await reserve(resourceId, 2, 3);
      await api.post(`/api/v1/reservations/${first.id}/cancel`).expect(200);
      const confirmed = await api.get('/api/v1/reservations').query({ resourceId, status: 'CONFIRMED', page: 1, limit: 1 }).expect(200);
      assert.deepEqual(confirmed.body.meta, { page: 1, limit: 1, total: 2, totalPages: 2 });
      assert.equal(confirmed.body.data.length, 1);
      assert.equal(confirmed.body.data[0].resourceId, resourceId);
      assert.equal(confirmed.body.data[0].status, 'CONFIRMED');
      const second = await api.get('/api/v1/reservations').query({ resourceId, status: 'CONFIRMED', page: 2, limit: 1 }).expect(200);
      assert.notEqual(second.body.data[0].id, confirmed.body.data[0].id);
      const cancelled = await api.get('/api/v1/reservations').query({ resourceId, status: 'CANCELLED' }).expect(200);
      assert.deepEqual(cancelled.body.meta, { page: 1, limit: 10, total: 1, totalPages: 1 });
      assert.equal(cancelled.body.data[0].id, first.id);
      const empty = await api.get('/api/v1/reservations').query({ resourceId, page: 1_000_000 }).expect(200);
      assert.deepEqual(empty.body.data, []);
      assert.deepEqual(empty.body.meta, { page: 1_000_000, limit: 10, total: 3, totalPages: 1 });
    });

    await suite.test('listagem rejeita filtros e paginação malformados', async () => {
      for (const query of [
        { page: '0' }, { page: '1.5' }, { page: '1e2' }, { page: '1000001' },
        { limit: '51' }, { limit: '0' }, { status: 'confirmed' }, { status: 'UNKNOWN' },
        { resourceId: 'invalid' }, { unknown: 'extra' },
      ]) {
        const response = await api.get('/api/v1/reservations').query(query);
        assert.equal(response.status, 400, JSON.stringify({ query, response: response.body }));
      }
    });

    await suite.test('PostgreSQL impede sobreposição simultânea mesmo sem passar pela API', async () => {
      const resourceId = await createResource();
      const periods = [window(0, 2), window(1, 3)];
      const results = await Promise.allSettled(periods.map((period) =>
        directInsert(resourceId, period.startsAt, period.endsAt),
      ));
      assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
      const rejectedIndex = results.findIndex((result) => result.status === 'rejected');
      const rejected = results[rejectedIndex];
      assert.ok(rejected && rejected.status === 'rejected');
      // A disputa simultânea no índice GiST pode ser resolvida por exclusão ou deadlock.
      assert.ok(['23P01', '40P01'].includes(rejected.reason.code), `SQLSTATE inesperado: ${String(rejected.reason.code)}`);
      if (rejected.reason.code === '23P01') {
        assert.equal(rejected.reason.constraint, 'reservations_no_overlap');
      }
      // Com o vencedor já confirmado, repetir o perdedor deve violar a exclusão.
      const losingPeriod = periods[rejectedIndex];
      await assert.rejects(directInsert(resourceId, losingPeriod.startsAt, losingPeriod.endsAt), {
        code: '23P01', constraint: 'reservations_no_overlap',
      });
      assert.equal(await prisma.reservation.count({ where: { resourceId } }), 1);
    });

    await suite.test('PostgreSQL mantém intervalo positivo e consistência do cancelamento', async () => {
      const resourceId = await createResource();
      const period = window();
      const isCheckViolation = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === '23514';
      await assert.rejects(directInsert(resourceId, period.startsAt, period.startsAt), isCheckViolation);
      const isInvalidRange = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && ['23514', '22000'].includes(String(error.code));
      await assert.rejects(directInsert(resourceId, period.endsAt, period.startsAt), isInvalidRange);
      await assert.rejects(directInsert(resourceId, period.startsAt, period.endsAt, 'CANCELLED', null), isCheckViolation);
      await assert.rejects(directInsert(resourceId, period.startsAt, period.endsAt, 'CONFIRMED', new Date().toISOString()), isCheckViolation);
      await directInsert(resourceId, period.startsAt, period.endsAt, 'CANCELLED', new Date().toISOString());
      await directInsert(resourceId, period.startsAt, period.endsAt);
      assert.equal(await prisma.reservation.count({ where: { resourceId } }), 2);
    });

    await suite.test('Swagger descreve reservas, disponibilidade, conflitos e cancelamento', async () => {
      const { body: document } = await api.get('/docs-json').expect(200);
      const reservations = document.paths['/api/v1/reservations'];
      assert.ok(reservations.post.responses['201']);
      assert.ok(reservations.post.responses['400']);
      assert.ok(reservations.post.responses['404']);
      assert.ok(reservations.post.responses['409']);
      assert.ok(reservations.get);
      assert.ok(document.paths['/api/v1/reservations/{id}'].get.responses['404']);
      assert.ok(document.paths['/api/v1/reservations/{id}/cancel'].post.responses['200']);
      assert.ok(document.paths['/api/v1/reservations/{id}/cancel'].post.responses['409']);
      assert.ok(document.paths['/api/v1/resources/{id}/availability'].get.responses['200']);
      const schema = document.components.schemas.CreateReservationDto;
      assert.deepEqual([...schema.required].sort(), ['endsAt', 'resourceId', 'startsAt', 'title']);
      assert.equal(schema.properties.requesterName, undefined);
      assert.equal(schema.properties.ownerId, undefined);
      assert.equal(schema.properties.startsAt.format, 'date-time');
      assert.equal(schema.properties.endsAt.format, 'date-time');
      assert.deepEqual([...document.components.schemas.ReservationStatus.enum].sort(), ['CANCELLED', 'CONFIRMED']);
    });
  } finally {
    try {
      if (createdResourceIds.size > 0) {
        const resourceIds = [...createdResourceIds];
        await prisma.reservation.deleteMany({ where: { resourceId: { in: resourceIds } } });
        await prisma.resource.deleteMany({ where: { id: { in: resourceIds } } });
      }
      if (adminId) await prisma.user.deleteMany({ where: { id: adminId } });
    } finally {
      await Promise.all([pool.end(), app.close()]);
    }
  }
});
