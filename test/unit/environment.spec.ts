import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getEnvironment } from '../../src/config/environment';

const databaseUrl = 'postgresql://reserva_test:reserva_test_local@127.0.0.1:55433/reserva_test?schema=public';
const environmentKeys = ['DATABASE_URL', 'PORT', 'HOST', 'CONTAINERIZED'] as const;
type EnvironmentKey = typeof environmentKeys[number];

function withEnvironment<T>(overrides: Partial<Record<EnvironmentKey, string | undefined>>, run: () => T): T {
  const previous = new Map(environmentKeys.map((key) => [key, process.env[key]]));
  try {
    for (const key of environmentKeys) delete process.env[key];
    process.env.DATABASE_URL = databaseUrl;
    for (const key of environmentKeys) {
      if (!(key in overrides)) continue;
      if (overrides[key] === undefined) delete process.env[key];
      else process.env[key] = overrides[key];
    }
    return run();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('ambiente usa loopback e porta 3003 por padrão, inclusive quando containerizado', () => {
  for (const containerized of [undefined, 'false', 'true']) {
    withEnvironment({ CONTAINERIZED: containerized }, () => {
      const config = getEnvironment();
      assert.equal(config.databaseUrl, databaseUrl);
      assert.equal(config.host, '127.0.0.1');
      assert.equal(config.port, 3003);
    });
  }
});

test('ambiente permite os endereços loopback explícitos e os limites válidos da porta', () => {
  for (const host of ['127.0.0.1', 'localhost', '::1']) {
    for (const port of ['1', '3003', '65535']) {
      withEnvironment({ HOST: host, PORT: port }, () => {
        assert.equal(getEnvironment().host, host);
        assert.equal(getEnvironment().port, Number(port));
      });
    }
  }
});

test('HOST 0.0.0.0 exige CONTAINERIZED exatamente true', () => {
  withEnvironment({ HOST: '0.0.0.0', CONTAINERIZED: 'true' }, () => {
    assert.equal(getEnvironment().host, '0.0.0.0');
  });
  for (const containerized of [undefined, '', 'false', '1', 'TRUE', ' true ']) {
    withEnvironment({ HOST: '0.0.0.0', CONTAINERIZED: containerized }, () => {
      assert.throws(() => getEnvironment(), /HOST/, String(containerized));
    });
  }
});

test('ambiente rejeita interfaces não autorizadas mesmo dentro do container', () => {
  for (const host of ['', '::', '0.0.0.1', '192.168.1.2', 'example.com', '127.0.0.1 ']) {
    for (const containerized of [undefined, 'true']) {
      withEnvironment({ HOST: host, CONTAINERIZED: containerized }, () => {
        assert.throws(() => getEnvironment(), /HOST/, JSON.stringify({ host, containerized }));
      });
    }
  }
});

test('ambiente rejeita portas fora da faixa e representações permissivas', () => {
  for (const port of ['', '0', '-1', '65536', '1.5', '1e3', '3003 ', ' 3003', 'NaN', 'Infinity', '3003abc']) {
    withEnvironment({ PORT: port }, () => {
      assert.throws(() => getEnvironment(), /PORT/, JSON.stringify(port));
    });
  }
});

test('ambiente exige uma URL PostgreSQL com servidor e nome do banco', () => {
  for (const invalidUrl of [undefined, '', 'not-a-url', 'https://localhost/reserva', 'postgresql:///reserva', 'postgresql://localhost', 'postgresql://localhost/']) {
    withEnvironment({ DATABASE_URL: invalidUrl }, () => {
      assert.throws(() => getEnvironment(), /DATABASE_URL/, JSON.stringify(invalidUrl));
    });
  }
  withEnvironment({ DATABASE_URL: 'postgres://127.0.0.1/reserva' }, () => {
    assert.equal(getEnvironment().databaseUrl, 'postgres://127.0.0.1/reserva');
  });
});

test('isolamento dos cenários restaura variáveis de ambiente mesmo quando a validação falha', () => {
  const before = environmentKeys.map((key) => [key, process.env[key]]);
  assert.throws(() => withEnvironment({ HOST: '192.168.1.2', PORT: '65535', CONTAINERIZED: 'true' }, () => getEnvironment()), /HOST/);
  assert.deepEqual(environmentKeys.map((key) => [key, process.env[key]]), before);
  withEnvironment({ PORT: '1' }, () => assert.equal(getEnvironment().port, 1));
  assert.deepEqual(environmentKeys.map((key) => [key, process.env[key]]), before);
});
