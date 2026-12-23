const { spawnSync } = require('node:child_process');
const { readdirSync } = require('node:fs');
const { randomBytes } = require('node:crypto');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const databaseUrl =
  'postgresql://reserva_test:reserva_test_local@127.0.0.1:55433/reserva_test?schema=public';
const env = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: databaseUrl,
  JWT_SECRET: randomBytes(32).toString('hex'),
};

function run(label, command, args) {
  console.log(`\n${label}`);
  const result = spawnSync(command, args, {
    cwd: projectRoot,
    env,
    stdio: 'inherit',
    windowsHide: true,
  });

  if (result.error) {
    console.error(`Não foi possível executar ${command}: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log('E2E usa somente o PostgreSQL descartável em 127.0.0.1:55433.');
run('Preparando banco de testes...', 'docker', [
  'compose', '--profile', 'test', 'up', '-d', '--wait', '--wait-timeout', '120', 'postgres-test',
]);
run('Gerando cliente Prisma...', process.execPath, [
  'node_modules/prisma/build/index.js', 'generate',
]);
run('Aplicando migrações no banco de testes...', process.execPath, [
  'node_modules/prisma/build/index.js', 'migrate', 'deploy',
]);
run('Compilando testes...', process.execPath, [
  'node_modules/typescript/bin/tsc', '-p', 'tsconfig.test.json',
]);
const testDirectory = path.join(projectRoot, 'dist-test', 'test', 'e2e');
const testFiles = readdirSync(testDirectory)
  .filter((file) => file.endsWith('.spec.js'))
  .sort()
  .map((file) => path.join(testDirectory, file));
if (testFiles.length === 0) {
  console.error('Nenhum teste E2E compilado foi encontrado.');
  process.exit(1);
}
run('Executando testes HTTP com PostgreSQL real...', process.execPath, ['--test', ...testFiles]);
