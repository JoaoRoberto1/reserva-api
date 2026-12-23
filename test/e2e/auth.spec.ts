import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { createApp } from '../../src/app';
import { PasswordService } from '../../src/auth/password.service';
import { PrismaService } from '../../src/database/prisma.service';
import { UserRole } from '../../src/generated/prisma/client';
import { createIdentity, testPassword } from '../support/auth-fixture';

const testDatabaseUrl =
  'postgresql://reserva_test:reserva_test_local@127.0.0.1:55433/reserva_test?schema=public';
const hour = 60 * 60 * 1000;

function requireTestDatabase() {
  assert.equal(process.env.DATABASE_URL, testDatabaseUrl, 'Execute npm run test:e2e para usar somente o banco descartável.');
}

function assertPublicUser(user: Record<string, unknown>) {
  assert.deepEqual(Object.keys(user).sort(), ['email', 'id', 'name', 'role']);
  assert.doesNotMatch(JSON.stringify(user), /password|passwordHash|\$argon|scrypt/i);
}

test('autenticação, papéis e propriedade das reservas com PostgreSQL real', { timeout: 120_000 }, async (suite) => {
  requireTestDatabase();
  const app = await createApp({ logger: false });
  const prisma = app.get(PrismaService);
  const userIds = new Set<string>();
  const resourceIds = new Set<string>();
  const prefix = `A${randomBytes(4).toString('hex').toUpperCase()}`;
  const startsAt = Math.ceil((Date.now() + 48 * hour) / hour) * hour;
  const period = (start = 0, end = start + 1) => ({
    startsAt: new Date(startsAt + start * hour).toISOString(),
    endsAt: new Date(startsAt + end * hour).toISOString(),
  });
  let registeredEmail = '';
  let registeredId = '';
  let registrationToken = '';

  try {
    await app.init();
    const anonymous = request(app.getHttpServer());
    const admin = await createIdentity(app, UserRole.ADMIN, 'Admin de testes');
    userIds.add(admin.user.id);
    const alice = await createIdentity(app, UserRole.USER, 'Alice de testes');
    userIds.add(alice.user.id);
    const bob = await createIdentity(app, UserRole.USER, 'Bruno de testes');
    userIds.add(bob.user.id);
    const createResource = async () => {
      const { body } = await admin.api.post('/api/v1/resources').send({
        code: `${prefix}-${resourceIds.size + 1}`, name: 'Sala de autorização', type: 'ROOM', location: 'Andar de testes',
      }).expect(201);
      resourceIds.add(body.id);
      return body.id as string;
    };
    const payload = (resourceId: string, start = 0) => ({ resourceId, title: 'Planejamento autorizado', ...period(start) });
    const register = async (body: object) => {
      const response = await anonymous.post('/api/v1/auth/register').send(body);
      if (response.status === 201) userIds.add(response.body.user.id);
      return response;
    };

    await suite.test('rotas de negócio e perfil exigem Bearer; health e documentação são públicos', async () => {
      const id = randomUUID();
      for (const [method, path] of [
        ['get', '/api/v1/auth/me'], ['get', '/api/v1/resources'], ['post', '/api/v1/resources'],
        ['get', `/api/v1/resources/${id}`], ['patch', `/api/v1/resources/${id}`],
        ['get', `/api/v1/resources/${id}/availability`], ['get', '/api/v1/reservations'],
        ['post', '/api/v1/reservations'], ['get', `/api/v1/reservations/${id}`],
        ['post', `/api/v1/reservations/${id}/cancel`],
      ] as const) {
        await anonymous[method](path).expect(401);
      }
      await anonymous.get('/api/v1/health').expect(200);
      await anonymous.get('/docs').expect(200);
      await anonymous.get('/docs-json').expect(200);
    });

    await suite.test('cadastro normaliza nome/e-mail, cria USER e retorna somente dados públicos', async () => {
      registeredEmail = `register-${randomUUID()}@example.test`;
      const response = await register({ name: '  Nova Pessoa  ', email: `  ${registeredEmail.toUpperCase()}  `, password: testPassword });
      assert.equal(response.status, 201, JSON.stringify(response.body));
      assert.equal(response.headers['cache-control'], 'no-store');
      registeredId = response.body.user.id;
      registrationToken = response.body.accessToken;
      assert.equal(response.body.tokenType, 'Bearer');
      assert.equal(response.body.expiresIn, 900);
      assert.equal(response.body.user.name, 'Nova Pessoa');
      assert.equal(response.body.user.email, registeredEmail);
      assert.equal(response.body.user.role, 'USER');
      assertPublicUser(response.body.user);
      assert.equal(typeof registrationToken, 'string');
      assert.doesNotMatch(JSON.stringify(response.body), /passwordHash/);
      const persisted = await prisma.user.findUniqueOrThrow({ where: { id: registeredId } });
      assert.equal(persisted.role, 'USER');
      assert.equal(persisted.active, true);
      assert.notEqual(persisted.passwordHash, testPassword);
      assert.ok(await app.get(PasswordService).verify(persisted.passwordHash, testPassword));
      const claims = await app.get(JwtService).verifyAsync(registrationToken);
      assert.equal(claims.sub, registeredId);
      assert.equal(claims.exp - claims.iat, 900);
      assert.equal(claims.password, undefined);
      assert.equal(claims.passwordHash, undefined);
    });

    await suite.test('cadastro duplicado, inclusive com caixa diferente, retorna 409 sem detalhes do banco', async () => {
      const response = await register({ name: 'Outra Pessoa', email: registeredEmail.toUpperCase(), password: testPassword });
      assert.equal(response.status, 409, JSON.stringify(response.body));
      assert.doesNotMatch(JSON.stringify(response.body), /Prisma|P2002|passwordHash|node_modules/);
      assert.equal(await prisma.user.count({ where: { email: registeredEmail } }), 1);
    });

    await suite.test('cadastro não permite definir role ou active e rejeita nome com caractere nulo', async () => {
      const body = { name: 'Pessoa comum', email: `blocked-${randomUUID()}@example.test`, password: testPassword };
      for (const extra of [{ role: 'ADMIN' }, { active: false }, { name: 'Pessoa\u0000comum' }]) {
        const response = await register({ ...body, ...extra });
        assert.equal(response.status, 400, JSON.stringify(response.body));
      }
      assert.equal(await prisma.user.count({ where: { email: body.email } }), 0);
    });

    await suite.test('login e /me usam credenciais reais, e-mail normalizado e resposta sem hash', async () => {
      const response = await anonymous.post('/api/v1/auth/login').send({ email: `  ${registeredEmail.toUpperCase()}  `, password: testPassword }).expect(200);
      assert.equal(response.headers['cache-control'], 'no-store');
      assert.equal(response.body.expiresIn, 900);
      assert.equal(response.body.tokenType, 'Bearer');
      assert.equal(response.body.user.id, registeredId);
      assertPublicUser(response.body.user);
      const profile = await anonymous.get('/api/v1/auth/me').set('Authorization', `Bearer ${response.body.accessToken}`).expect(200);
      assert.equal(profile.headers['cache-control'], 'no-store');
      assert.deepEqual(profile.body, response.body.user);
      await anonymous.get('/api/v1/auth/me').set('Authorization', `Bearer ${registrationToken}`).expect(200);
    });

    await suite.test('senha incorreta e conta inexistente têm a mesma resposta genérica 401', async () => {
      const wrongPassword = await anonymous.post('/api/v1/auth/login').send({ email: registeredEmail, password: 'Wrong-password-test!' }).expect(401);
      const missing = await anonymous.post('/api/v1/auth/login').send({ email: `missing-${randomUUID()}@example.test`, password: testPassword }).expect(401);
      assert.deepEqual(wrongPassword.body, missing.body);
      assert.equal(wrongPassword.body.message, 'E-mail ou senha inválidos.');
      assert.doesNotMatch(JSON.stringify(wrongPassword.body), /passwordHash|Prisma|node_modules/);
    });

    await suite.test('USER consulta recursos e disponibilidade, mas somente ADMIN cria e altera recursos', async () => {
      const resourceId = await createResource();
      await alice.api.get('/api/v1/resources').expect(200);
      await alice.api.get(`/api/v1/resources/${resourceId}`).expect(200);
      await alice.api.get(`/api/v1/resources/${resourceId}/availability`).query(period()).expect(200);
      await alice.api.post('/api/v1/resources').send({ code: `${prefix}-DENIED`, name: 'Sala negada', type: 'ROOM', location: 'Térreo' }).expect(403);
      await alice.api.patch(`/api/v1/resources/${resourceId}`).send({ active: false }).expect(403);
      assert.equal((await prisma.resource.findUniqueOrThrow({ where: { id: resourceId } })).active, true);
      await admin.api.patch(`/api/v1/resources/${resourceId}`).send({ description: 'Alteração permitida' }).expect(200);
    });

    await suite.test('nova reserva obtém dono e solicitante da sessão e rejeita esses campos no body', async () => {
      const resourceId = await createResource();
      for (const extra of [{ ownerId: bob.user.id }, { requesterName: bob.user.name }, { role: 'ADMIN' }]) {
        await alice.api.post('/api/v1/reservations').send({ ...payload(resourceId), ...extra }).expect(400);
      }
      const response = await alice.api.post('/api/v1/reservations').send(payload(resourceId)).expect(201);
      assert.equal(response.body.ownerId, alice.user.id);
      assert.equal(response.body.requesterName, alice.user.name);
      assert.doesNotMatch(JSON.stringify(response.body), /passwordHash|accessToken/);
      const persisted = await prisma.reservation.findUniqueOrThrow({ where: { id: response.body.id } });
      assert.equal(persisted.ownerId, alice.user.id);
      assert.equal(persisted.requesterName, alice.user.name);
    });

    await suite.test('USER lista somente as próprias reservas com total, paginação e filtros corretos', async () => {
      const resourceId = await createResource();
      const first = await alice.api.post('/api/v1/reservations').send(payload(resourceId)).expect(201);
      const second = await alice.api.post('/api/v1/reservations').send(payload(resourceId, 1)).expect(201);
      await bob.api.post('/api/v1/reservations').send(payload(resourceId, 2)).expect(201);
      const page = await alice.api.get('/api/v1/reservations').query({ resourceId, page: 1, limit: 1 }).expect(200);
      assert.deepEqual(page.body.meta, { page: 1, limit: 1, total: 2, totalPages: 2 });
      assert.deepEqual(page.body.data.map((item: { id: string }) => item.id), [first.body.id]);
      const nextPage = await alice.api.get('/api/v1/reservations').query({ resourceId, page: 2, limit: 1 }).expect(200);
      assert.equal(nextPage.body.data[0].id, second.body.id);
      const bobList = await bob.api.get('/api/v1/reservations').query({ resourceId }).expect(200);
      assert.equal(bobList.body.meta.total, 1);
      assert.equal(bobList.body.data[0].ownerId, bob.user.id);
      await alice.api.post(`/api/v1/reservations/${first.body.id}/cancel`).expect(200);
      const cancelled = await alice.api.get('/api/v1/reservations').query({ resourceId, status: 'CANCELLED' }).expect(200);
      assert.equal(cancelled.body.meta.total, 1);
      assert.equal(cancelled.body.data[0].id, first.body.id);
      const all = await admin.api.get('/api/v1/reservations').query({ resourceId }).expect(200);
      assert.equal(all.body.meta.total, 3);
      await alice.api.get('/api/v1/reservations').query({ resourceId, ownerId: bob.user.id }).expect(400);
    });

    await suite.test('USER não consulta nem cancela reserva alheia e recebe o mesmo 404 de item ausente', async () => {
      const resourceId = await createResource();
      const reservation = await alice.api.post('/api/v1/reservations').send(payload(resourceId)).expect(201);
      const own = await alice.api.get(`/api/v1/reservations/${reservation.body.id}`).expect(200);
      assert.equal(own.body.ownerId, alice.user.id);
      const forbidden = await bob.api.get(`/api/v1/reservations/${reservation.body.id}`).expect(404);
      const absent = await bob.api.get(`/api/v1/reservations/${randomUUID()}`).expect(404);
      assert.deepEqual(forbidden.body, absent.body);
      const cancel = await bob.api.post(`/api/v1/reservations/${reservation.body.id}/cancel`).expect(404);
      const absentCancel = await bob.api.post(`/api/v1/reservations/${randomUUID()}/cancel`).expect(404);
      assert.deepEqual(cancel.body, absentCancel.body);
      assert.equal((await prisma.reservation.findUniqueOrThrow({ where: { id: reservation.body.id } })).status, 'CONFIRMED');
      await admin.api.get(`/api/v1/reservations/${reservation.body.id}`).expect(200);
      const adminCancelled = await admin.api.post(`/api/v1/reservations/${reservation.body.id}/cancel`).expect(200);
      assert.equal(adminCancelled.body.status, 'CANCELLED');
      assert.equal(adminCancelled.body.ownerId, alice.user.id);
      await bob.api.post(`/api/v1/reservations/${reservation.body.id}/cancel`).expect(404);
    });

    await suite.test('reservas legadas sem dono são administradas somente por ADMIN e continuam bloqueando o horário', async () => {
      const resourceId = await createResource();
      const legacy = await prisma.reservation.create({ data: {
        resourceId, title: 'Reserva anterior à autenticação', requesterName: 'Solicitante legado',
        startsAt: new Date(period().startsAt), endsAt: new Date(period().endsAt),
      } });
      assert.equal(legacy.ownerId, null);
      await alice.api.get(`/api/v1/reservations/${legacy.id}`).expect(404);
      await alice.api.post(`/api/v1/reservations/${legacy.id}/cancel`).expect(404);
      const ownList = await alice.api.get('/api/v1/reservations').query({ resourceId }).expect(200);
      assert.deepEqual(ownList.body.meta, { page: 1, limit: 10, total: 0, totalPages: 0 });
      assert.deepEqual(ownList.body.data, []);
      const available = await alice.api.get(`/api/v1/resources/${resourceId}/availability`).query(period()).expect(200);
      assert.equal(available.body.reason, 'OVERLAP');
      assert.equal(available.body.available, false);
      assert.equal(available.body.requesterName, undefined);
      assert.equal(available.body.ownerId, undefined);
      await alice.api.post('/api/v1/reservations').send(payload(resourceId)).expect(409);
      const visible = await admin.api.get(`/api/v1/reservations/${legacy.id}`).expect(200);
      assert.equal(visible.body.ownerId, null);
      const adminList = await admin.api.get('/api/v1/reservations').query({ resourceId }).expect(200);
      assert.equal(adminList.body.meta.total, 1);
      await admin.api.post(`/api/v1/reservations/${legacy.id}/cancel`).expect(200);
      await alice.api.post('/api/v1/reservations').send(payload(resourceId)).expect(201);
    });

    await suite.test('concorrência entre usuários distintos permite somente uma reserva no mesmo horário', async () => {
      const resourceId = await createResource();
      const results = await Promise.all([
        alice.api.post('/api/v1/reservations').send(payload(resourceId)),
        bob.api.post('/api/v1/reservations').send(payload(resourceId)),
      ]);
      assert.deepEqual(results.map((response) => response.status).sort(), [201, 409]);
      const persisted = await prisma.reservation.findMany({ where: { resourceId } });
      assert.equal(persisted.length, 1);
      assert.ok([alice.user.id, bob.user.id].includes(persisted[0].ownerId ?? ''));
    });

    await suite.test('papel atual vem do banco, e alterações de papel têm efeito sobre o token existente', async () => {
      const resourceId = await createResource();
      const oldRoleToken = await app.get(JwtService).signAsync({ sub: alice.user.id, role: 'ADMIN' });
      await anonymous.patch(`/api/v1/resources/${resourceId}`).set('Authorization', `Bearer ${oldRoleToken}`).set('X-User-Role', 'ADMIN').send({ active: false }).expect(403);
      await prisma.user.update({ where: { id: alice.user.id }, data: { role: 'ADMIN' } });
      try {
        await alice.api.patch(`/api/v1/resources/${resourceId}`).send({ active: false }).expect(200);
        const profile = await alice.api.get('/api/v1/auth/me').expect(200);
        assert.equal(profile.body.role, 'ADMIN');
      } finally {
        await prisma.user.update({ where: { id: alice.user.id }, data: { role: 'USER' } });
      }
      await alice.api.patch(`/api/v1/resources/${resourceId}`).send({ active: true }).expect(403);
    });

    await suite.test('usuário inativo perde acesso com token existente e recebe login genérico 401', async () => {
      await prisma.user.update({ where: { id: bob.user.id }, data: { active: false } });
      try {
        await bob.api.get('/api/v1/auth/me').expect(401);
        await bob.api.get('/api/v1/resources').expect(401);
        await bob.api.get('/api/v1/reservations').expect(401);
        const login = await anonymous.post('/api/v1/auth/login').send({ email: bob.user.email, password: testPassword }).expect(401);
        assert.equal(login.body.message, 'E-mail ou senha inválidos.');
      } finally {
        await prisma.user.update({ where: { id: bob.user.id }, data: { active: true } });
      }
      await bob.api.get('/api/v1/auth/me').expect(200);
    });

    await suite.test('token expirado, usuário ausente e credencial sem Bearer não autenticam', async () => {
      const expired = await app.get(JwtService).signAsync({ sub: alice.user.id }, { expiresIn: -1 });
      const absent = await app.get(JwtService).signAsync({ sub: randomUUID() });
      for (const header of [`Bearer ${expired}`, `Bearer ${absent}`, 'Bearer invalid', `Basic ${alice.token}`]) {
        await anonymous.get('/api/v1/auth/me').set('Authorization', header).expect(401);
      }
      await anonymous.get('/api/v1/auth/me').query({ accessToken: alice.token }).expect(401);
    });

    await suite.test('Swagger documenta Bearer, permissões e contratos sem senha em respostas', async () => {
      const { body: document } = await anonymous.get('/docs-json').expect(200);
      const schemes = Object.values(document.components.securitySchemes) as Array<{ type: string; scheme: string }>;
      assert.ok(schemes.some((scheme) => scheme.type === 'http' && scheme.scheme === 'bearer'));
      for (const path of ['/api/v1/auth/me', '/api/v1/resources', '/api/v1/reservations']) {
        assert.ok(document.paths[path].get.security?.length > 0, path);
        assert.ok(document.paths[path].get.responses['401'], path);
      }
      assert.ok(document.paths['/api/v1/resources'].post.responses['403']);
      assert.ok(document.paths['/api/v1/auth/register'].post.responses['429']);
      assert.ok(document.paths['/api/v1/auth/login'].post.responses['429']);
      assert.equal(document.paths['/api/v1/auth/register'].post.security?.length ?? 0, 0);
      assert.equal(document.paths['/api/v1/auth/login'].post.security?.length ?? 0, 0);
    });
  } finally {
    try {
      if (resourceIds.size) {
        await prisma.reservation.deleteMany({ where: { resourceId: { in: [...resourceIds] } } });
        await prisma.resource.deleteMany({ where: { id: { in: [...resourceIds] } } });
      }
      if (userIds.size) await prisma.user.deleteMany({ where: { id: { in: [...userIds] } } });
    } finally {
      await app.close();
    }
  }
});

test('limites de login e cadastro são aplicados por IP sem confiar em X-Forwarded-For', { timeout: 30_000 }, async () => {
  requireTestDatabase();
  const app = await createApp({ logger: false });
  try {
    await app.init();
    const api = request(app.getHttpServer());
    // DTOs inválidos contam como tentativas, sem criar contas ou depender de relógios artificiais.
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await api.post('/api/v1/auth/login').send({ email: 'invalid', password: '' }).expect(400);
    }
    const login = await api.post('/api/v1/auth/login').set('X-Forwarded-For', '192.0.2.1').send({ email: 'invalid', password: '' }).expect(429);
    assert.ok(Number(login.headers['retry-after']) > 0);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await api.post('/api/v1/auth/register').send({ name: '', email: 'invalid', password: '' }).expect(400);
    }
    const register = await api.post('/api/v1/auth/register').set('X-Forwarded-For', '192.0.2.2').send({ name: '', email: 'invalid', password: '' }).expect(429);
    assert.ok(Number(register.headers['retry-after']) > 0);
    await api.get('/api/v1/health').expect(200);
  } finally {
    await app.close();
  }
});
