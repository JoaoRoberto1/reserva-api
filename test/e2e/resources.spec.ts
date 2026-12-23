import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { PrismaService } from '../../src/database/prisma.service';
import { UserRole } from '../../src/generated/prisma/client';
import { createIdentity } from '../support/auth-fixture';

const testDatabaseUrl =
  'postgresql://reserva_test:reserva_test_local@127.0.0.1:55433/reserva_test?schema=public';

test('API de recursos com PostgreSQL real', { timeout: 120_000 }, async (suite) => {
  assert.equal(process.env.DATABASE_URL, testDatabaseUrl, 'Execute npm run test:e2e para usar somente o banco descartável.');

  const app = await createApp({ logger: false });
  const prisma = app.get(PrismaService);
  const createdIds = new Set<string>();
  const prefix = `T${randomBytes(4).toString('hex').toUpperCase()}`;
  const payload = {
    code: `${prefix}-ROOM-A`,
    name: `${prefix} Sala principal`,
    type: 'ROOM',
    location: 'Segundo andar',
    description: 'Sala com projetor e seis lugares.',
  };
  let roomId = '';
  let equipmentId = '';
  let adminId = '';

  try {
    await app.init();
    const identity = await createIdentity(app, UserRole.ADMIN);
    adminId = identity.user.id;
    const api = identity.api;

    await suite.test('POST retorna 201 e persiste o recurso normalizado no PostgreSQL', async () => {
      const response = await api.post('/api/v1/resources').send({
        ...payload, code: `  ${payload.code.toLowerCase()}  `, name: `  ${payload.name}  `,
      });
      if (response.status === 201) createdIds.add(response.body.id);
      assert.equal(response.status, 201, JSON.stringify(response.body));
      roomId = response.body.id;
      assert.match(roomId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
      assert.equal(response.body.code, payload.code);
      assert.equal(response.body.name, payload.name);
      assert.equal(response.body.active, true);
      assert.ok(Number.isFinite(Date.parse(response.body.createdAt)));
      assert.ok(Number.isFinite(Date.parse(response.body.updatedAt)));
      const persisted = await prisma.resource.findUnique({ where: { id: roomId } });
      assert.ok(persisted);
      assert.equal(persisted.code, payload.code);
      assert.equal(persisted.description, payload.description);
    });

    await suite.test('GET por UUID recupera o recurso cadastrado', async () => {
      const response = await api.get(`/api/v1/resources/${roomId}`).expect(200);
      assert.equal(response.body.id, roomId);
      assert.equal(response.body.type, 'ROOM');
    });

    await suite.test('POST aceita equipamento sem descrição', async () => {
      const response = await api.post('/api/v1/resources').send({
        code: `${prefix}-EQUIP-B`, name: `${prefix} Projetor portátil`, type: 'EQUIPMENT', location: 'Depósito',
      });
      if (response.status === 201) createdIds.add(response.body.id);
      assert.equal(response.status, 201, JSON.stringify(response.body));
      equipmentId = response.body.id;
      assert.equal(response.body.description, null);
    });

    await suite.test('GET lista aplica busca, paginação, tipo e estado ativo', async () => {
      const response = await api.get('/api/v1/resources').query({ q: prefix, page: 1, limit: 1 }).expect(200);
      assert.equal(response.body.data.length, 1);
      assert.deepEqual(response.body.meta, { page: 1, limit: 1, total: 2, totalPages: 2 });
      const second = await api.get('/api/v1/resources').query({ q: prefix, page: 2, limit: 1 }).expect(200);
      assert.equal(second.body.data.length, 1);
      assert.notEqual(second.body.data[0].id, response.body.data[0].id);
      const filtered = await api.get('/api/v1/resources').query({ q: prefix.toLowerCase(), type: 'EQUIPMENT', active: 'true' }).expect(200);
      assert.equal(filtered.body.data.length, 1);
      assert.equal(filtered.body.data[0].id, equipmentId);
      assert.deepEqual(filtered.body.meta, { page: 1, limit: 10, total: 1, totalPages: 1 });
      const empty = await api.get('/api/v1/resources').query({ q: `${prefix} inexistente` }).expect(200);
      assert.deepEqual(empty.body.data, []);
      assert.deepEqual(empty.body.meta, { page: 1, limit: 10, total: 0, totalPages: 0 });
    });

    await suite.test('POST rejeita payload inválido, campos extras e null obrigatório', async () => {
      const invalidBodies = [
        {},
        { ...payload, code: 'A' },
        { ...payload, name: '  ' },
        { ...payload, location: 'X' },
        { ...payload, type: 'VEHICLE' },
        { ...payload, description: 'x'.repeat(1001) },
        { ...payload, code: null },
        { ...payload, name: null },
        { ...payload, type: null },
        { ...payload, location: null },
        { ...payload, active: null },
        { ...payload, active: 'false' },
        { ...payload, unknown: 'extra' },
      ];
      for (const body of invalidBodies) {
        const response = await api.post('/api/v1/resources').send(body);
        if (response.status === 201) createdIds.add(response.body.id);
        assert.equal(response.status, 400, JSON.stringify({ body, response: response.body }));
      }
    });

    await suite.test('GET rejeita UUID inválido e retorna 404 para UUID inexistente', async () => {
      await api.get('/api/v1/resources/not-a-uuid').expect(400);
      await api.get(`/api/v1/resources/${randomUUID()}`).expect(404);
    });

    await suite.test('GET rejeita paginação e filtros inválidos', async () => {
      for (const query of [
        { page: '0' }, { page: '1.5' }, { page: '1e2' }, { limit: '51' }, { active: 'yes' },
        { active: '1' }, { type: 'room' }, { q: '   ' }, { q: 'x'.repeat(101) }, { unknown: 'extra' },
      ]) {
        const response = await api.get('/api/v1/resources').query(query);
        assert.equal(response.status, 400, JSON.stringify({ query, response: response.body }));
      }
    });

    await suite.test('POST retorna 409 para código duplicado mesmo com caixa diferente', async () => {
      const response = await api.post('/api/v1/resources').send({ ...payload, code: payload.code.toLowerCase() });
      if (response.status === 201) createdIds.add(response.body.id);
      assert.equal(response.status, 409, JSON.stringify(response.body));
      assert.doesNotMatch(JSON.stringify(response.body), /PrismaClient|P2002|node_modules/);
    });

    await suite.test('duas requisições simultâneas com o mesmo código geram um 201 e um 409', async () => {
      const body = { ...payload, code: `${prefix}-RACE` };
      const responses = await Promise.all([
        api.post('/api/v1/resources').send(body),
        api.post('/api/v1/resources').send(body),
      ]);
      for (const response of responses) {
        if (response.status === 201) createdIds.add(response.body.id);
      }
      assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
      assert.equal(await prisma.resource.count({ where: { code: body.code } }), 1);
    });

    await suite.test('PATCH altera estado, limpa descrição e preserva os demais campos', async () => {
      const response = await api.patch(`/api/v1/resources/${roomId}`).send({ active: false, description: null }).expect(200);
      assert.equal(response.body.active, false);
      assert.equal(response.body.description, null);
      assert.equal(response.body.name, payload.name);
      const persisted = await prisma.resource.findUniqueOrThrow({ where: { id: roomId } });
      assert.equal(persisted.active, false);
      assert.equal(persisted.description, null);
      const filtered = await api.get('/api/v1/resources').query({ q: prefix, active: 'false' }).expect(200);
      assert.equal(filtered.body.data.length, 1);
      assert.equal(filtered.body.data[0].id, roomId);
    });

    await suite.test('PATCH rejeita alteração vazia, null obrigatório, extras e código duplicado', async () => {
      for (const body of [{}, { active: null }, { active: 'false' }, { code: null }, { name: null }, { type: null }, { location: null }, { unknown: true }]) {
        await api.patch(`/api/v1/resources/${roomId}`).send(body).expect(400);
      }
      await api.patch(`/api/v1/resources/${equipmentId}`).send({ code: payload.code }).expect(409);
      await api.patch(`/api/v1/resources/${randomUUID()}`).send({ name: 'Novo nome' }).expect(404);
      await api.patch('/api/v1/resources/not-a-uuid').send({ name: 'Novo nome' }).expect(400);
    });

    await suite.test('health verifica conectividade real com o banco', async () => {
      const response = await api.get('/api/v1/health').expect(200);
      assert.equal(response.body.status, 'ok');
      assert.equal(response.body.database, 'up');
    });

    await suite.test('Swagger expõe interface e contratos dos recursos', async () => {
      await api.get('/docs').expect(200).expect('Content-Type', /html/);
      const response = await api.get('/docs-json').expect(200);
      const document = response.body;
      assert.match(document.openapi, /^3\./);
      assert.ok(document.paths['/api/v1/resources'].post.responses['201']);
      assert.ok(document.paths['/api/v1/resources'].post.responses['400']);
      assert.ok(document.paths['/api/v1/resources'].post.responses['409']);
      assert.ok(document.paths['/api/v1/resources'].get);
      assert.ok(document.paths['/api/v1/resources/{id}'].get.responses['404']);
      assert.ok(document.paths['/api/v1/resources/{id}'].patch);
      const createSchema = document.components.schemas.CreateResourceDto;
      assert.deepEqual([...createSchema.required].sort(), ['code', 'location', 'name', 'type']);
      assert.deepEqual([...document.components.schemas.ResourceType.enum].sort(), ['EQUIPMENT', 'ROOM']);
    });
  } finally {
    try {
      if (createdIds.size > 0) {
        await prisma.resource.deleteMany({ where: { id: { in: [...createdIds] } } });
      }
      if (adminId) await prisma.user.deleteMany({ where: { id: adminId } });
    } finally {
      await app.close();
    }
  }
});
