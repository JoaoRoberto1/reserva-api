import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ClassConstructor, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from '../../src/auth/dto/login.dto';
import { RegisterDto } from '../../src/auth/dto/register.dto';

const registration = { name: 'Roberto Felix', email: 'roberto@example.test', password: 'Senha somente para teste!' };

async function inspect<T extends object>(dto: ClassConstructor<T>, input: object) {
  const value = plainToInstance(dto, input);
  const errors = await validate(value, { whitelist: true, forbidNonWhitelisted: true });
  return { value, errors: errors.map((error) => error.property) };
}

test('cadastro normaliza nome/e-mail e preserva a senha exatamente como enviada', async () => {
  const password = '  senha com espaços  ';
  const { value, errors } = await inspect(RegisterDto, {
    name: '  Roberto Felix  ', email: '  ROBERTO@EXAMPLE.TEST  ', password,
  });
  assert.deepEqual(errors, []);
  assert.equal(value.name, registration.name);
  assert.equal(value.email, registration.email);
  assert.equal(value.password, password);
  const login = await inspect(LoginDto, { email: '  ROBERTO@EXAMPLE.TEST  ', password });
  assert.deepEqual(login.errors, []);
  assert.equal(login.value.email, registration.email);
  assert.equal(login.value.password, password);
});

test('cadastro exige os campos, rejeita null e valida o nome antes do banco', async () => {
  for (const field of Object.keys(registration)) {
    const missing: Record<string, unknown> = { ...registration };
    delete missing[field];
    assert.ok((await inspect(RegisterDto, missing)).errors.includes(field), field);
    assert.ok((await inspect(RegisterDto, { ...registration, [field]: null })).errors.includes(field), field);
  }
  for (const name of ['ab', '   ', 'a'.repeat(101), 'Roberto\u0000Felix', 123, {}]) {
    assert.ok((await inspect(RegisterDto, { ...registration, name })).errors.includes('name'), JSON.stringify(name));
  }
  assert.deepEqual((await inspect(RegisterDto, { ...registration, name: 'a'.repeat(100) })).errors, []);
});

test('cadastro não aceita perfil, estado, identificador ou hash fornecido pelo cliente', async () => {
  for (const [field, value] of [['role', 'ADMIN'], ['role', 'USER'], ['active', true], ['id', randomUUID()], ['passwordHash', 'hash'], ['unknown', true]]) {
    assert.ok((await inspect(RegisterDto, { ...registration, [String(field)]: value })).errors.includes(String(field)), String(field));
  }
});

test('cadastro e login validam e-mail e limites de senha sem coerção de tipos', async () => {
  const dtos: Array<ClassConstructor<object>> = [RegisterDto, LoginDto];
  for (const dto of dtos) {
    const body = dto === RegisterDto ? registration : { email: registration.email, password: registration.password };
    for (const password of ['', 'x'.repeat(11), 'x'.repeat(129), null, 123, false, ['password']]) {
      assert.ok((await inspect(dto, { ...body, password })).errors.includes('password'), `${dto.name}: ${JSON.stringify(password)}`);
    }
    for (const length of [12, 128]) {
      assert.deepEqual((await inspect(dto, { ...body, password: 'x'.repeat(length) })).errors, []);
    }
    for (const email of ['', '   ', 'invalid', 'person@', 'a'.repeat(255) + '@example.test', null, 123, ['person@example.test']]) {
      assert.ok((await inspect(dto, { ...body, email })).errors.includes('email'), `${dto.name}: ${JSON.stringify(email)}`);
    }
  }
});

test('login exige ambas as credenciais e rejeita dados extras', async () => {
  for (const body of [{}, { email: registration.email }, { password: registration.password }]) {
    assert.ok((await inspect(LoginDto, body)).errors.length > 0);
  }
  for (const field of ['role', 'active', 'name', 'passwordHash']) {
    assert.ok((await inspect(LoginDto, { email: registration.email, password: registration.password, [field]: 'extra' })).errors.includes(field));
  }
});
