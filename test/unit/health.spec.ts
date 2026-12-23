import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../src/database/prisma.service';
import { HealthController } from '../../src/health/health.controller';

test('health confirma uma consulta ao banco antes de informar disponibilidade', async () => {
  let calls = 0;
  const module = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{
      provide: PrismaService,
      useValue: { $queryRaw: async () => { calls += 1; return [{ '?column?': 1 }]; } },
    }],
  }).compile();

  try {
    assert.deepEqual(await module.get(HealthController).check(), {
      status: 'ok', database: 'up', version: '0.1.0',
    });
    assert.equal(calls, 1);
  } finally {
    await module.close();
  }
});

test('health retorna indisponibilidade 503 sem expor detalhes da falha do banco', async () => {
  const module = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{
      provide: PrismaService,
      useValue: { $queryRaw: async () => { throw new Error('Database connection refused: internal connection details'); } },
    }],
  }).compile();

  try {
    await assert.rejects(module.get(HealthController).check(), (error: unknown) => {
      assert.ok(error instanceof ServiceUnavailableException);
      assert.equal(error.getStatus(), 503);
      assert.deepEqual(error.getResponse(), { status: 'error', database: 'down', version: '0.1.0' });
      assert.doesNotMatch(JSON.stringify(error.getResponse()), /connection|internal|refused/i);
      return true;
    });
  } finally {
    await module.close();
  }
});
