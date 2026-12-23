import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ClassConstructor, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateResourceDto } from '../../src/resources/dto/create-resource.dto';
import { ListResourcesQueryDto } from '../../src/resources/dto/list-resources-query.dto';
import { UpdateResourceDto } from '../../src/resources/dto/update-resource.dto';

const resource = {
  code: 'sala-01',
  name: 'Sala de reunião',
  type: 'ROOM',
  location: 'Segundo andar',
};

async function inspect<T extends object>(dto: ClassConstructor<T>, input: object) {
  const value = plainToInstance(dto, input);
  const errors = await validate(value, { whitelist: true, forbidNonWhitelisted: true });
  return { value, errors: errors.map((error) => error.property) };
}

test('cadastro normaliza código, nome, localização e descrição', async () => {
  const { value, errors } = await inspect(CreateResourceDto, {
    ...resource,
    code: '  sala-01  ',
    name: '  Sala de reunião  ',
    location: '  Segundo andar  ',
    description: '  Projetor e seis lugares.  ',
  });
  assert.deepEqual(errors, []);
  assert.equal(value.code, 'SALA-01');
  assert.equal(value.name, resource.name);
  assert.equal(value.location, resource.location);
  assert.equal(value.description, 'Projetor e seis lugares.');
});

test('cadastro aceita os dois tipos e descrição ausente ou nula', async () => {
  for (const type of ['ROOM', 'EQUIPMENT']) {
    assert.deepEqual((await inspect(CreateResourceDto, { ...resource, type })).errors, []);
    assert.deepEqual((await inspect(CreateResourceDto, { ...resource, type, description: null })).errors, []);
  }
});

test('cadastro rejeita ausência e null nos campos obrigatórios', async () => {
  for (const field of ['code', 'name', 'type', 'location']) {
    const missing: Record<string, unknown> = { ...resource };
    delete missing[field];
    assert.ok((await inspect(CreateResourceDto, missing)).errors.includes(field), field);
    assert.ok((await inspect(CreateResourceDto, { ...resource, [field]: null })).errors.includes(field), field);
  }
});

test('cadastro rejeita códigos fora do formato e respeita limite de 32 caracteres', async () => {
  for (const code of ['', 'A', '_SALA', '-SALA', 'SALA 01', 'SALA/01', 'SALA.01', 'ÁREA', 'A'.repeat(33), 123]) {
    assert.ok((await inspect(CreateResourceDto, { ...resource, code })).errors.includes('code'), String(code));
  }
  for (const code of ['A1', 'SALA_01', 'A'.repeat(32)]) {
    assert.deepEqual((await inspect(CreateResourceDto, { ...resource, code })).errors, []);
  }
});

test('cadastro valida comprimentos depois de remover espaços', async () => {
  for (const [field, invalid] of [
    ['name', ['  ', 'ab', 'a'.repeat(101), false]],
    ['location', ['  ', 'a', 'a'.repeat(121), 42]],
    ['description', ['a'.repeat(1001), {}]],
  ] as const) {
    for (const value of invalid) {
      assert.ok((await inspect(CreateResourceDto, { ...resource, [field]: value })).errors.includes(field), field);
    }
  }
  assert.deepEqual((await inspect(CreateResourceDto, {
    ...resource, name: 'a'.repeat(100), location: 'a'.repeat(120), description: 'a'.repeat(1000),
  })).errors, []);
});

test('cadastro rejeita tipo desconhecido e campos não declarados', async () => {
  assert.ok((await inspect(CreateResourceDto, { ...resource, type: 'VEHICLE' })).errors.includes('type'));
  assert.ok((await inspect(CreateResourceDto, { ...resource, active: null })).errors.includes('active'));
  assert.ok((await inspect(CreateResourceDto, { ...resource, active: 'false' })).errors.includes('active'));
  assert.ok((await inspect(CreateResourceDto, { ...resource, admin: true })).errors.includes('admin'));
});

test('atualização aceita alteração parcial e limpeza de descrição', async () => {
  const { value, errors } = await inspect(UpdateResourceDto, { name: '  Sala nova  ', active: false, description: null });
  assert.deepEqual(errors, []);
  assert.equal(value.name, 'Sala nova');
  assert.equal(value.active, false);
  assert.equal(value.description, null);
});

test('atualização não permite null em campos obrigatórios nem booleano textual', async () => {
  for (const field of ['code', 'name', 'type', 'location', 'active']) {
    assert.ok((await inspect(UpdateResourceDto, { [field]: null })).errors.includes(field), field);
  }
  assert.ok((await inspect(UpdateResourceDto, { active: 'false' })).errors.includes('active'));
  assert.ok((await inspect(UpdateResourceDto, { unknown: 'value' })).errors.includes('unknown'));
});

test('consulta aplica paginação padrão e transforma strings válidas', async () => {
  const defaults = await inspect(ListResourcesQueryDto, {});
  assert.deepEqual(defaults.errors, []);
  assert.equal(defaults.value.page, 1);
  assert.equal(defaults.value.limit, 10);
  for (const active of ['true', 'false']) {
    const { value, errors } = await inspect(ListResourcesQueryDto, { page: '2', limit: '50', q: '  sala  ', type: 'ROOM', active });
    assert.deepEqual(errors, []);
    assert.equal(value.page, 2);
    assert.equal(value.limit, 50);
    assert.equal(value.q, 'sala');
    assert.equal(value.active, active === 'true');
  }
});

test('consulta rejeita paginação inválida e não converte valores permissivamente', async () => {
  for (const page of ['0', '-1', '1.5', '1e2', '9007199254740992', 'abc', '', null, ['1', '2']]) {
    assert.ok((await inspect(ListResourcesQueryDto, { page })).errors.includes('page'), JSON.stringify(page));
  }
  for (const limit of ['0', '-1', '51', '1.5', 'abc', null]) {
    assert.ok((await inspect(ListResourcesQueryDto, { limit })).errors.includes('limit'), JSON.stringify(limit));
  }
});

test('consulta rejeita filtros malformados, vazios, nulos e desconhecidos', async () => {
  for (const active of ['yes', '1', 'TRUE', '', null, ['true', 'false']]) {
    assert.ok((await inspect(ListResourcesQueryDto, { active })).errors.includes('active'), JSON.stringify(active));
  }
  for (const q of ['', '   ', 'a'.repeat(101), null]) {
    assert.ok((await inspect(ListResourcesQueryDto, { q })).errors.includes('q'), JSON.stringify(q));
  }
  assert.ok((await inspect(ListResourcesQueryDto, { type: 'room' })).errors.includes('type'));
  assert.ok((await inspect(ListResourcesQueryDto, { orderBy: 'name' })).errors.includes('orderBy'));
});
