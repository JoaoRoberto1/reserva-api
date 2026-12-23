import { createApp } from './app';
import { getEnvironment } from './config/environment';

async function bootstrap() {
  const { port, host } = getEnvironment();
  const app = await createApp();
  app.enableShutdownHooks();
  await app.listen(port, host);
  console.log(`Reserva API: http://${host}:${port}/docs`);
}

void bootstrap().catch(() => {
  console.error('Não foi possível iniciar a Reserva API. Confira o arquivo .env, o PostgreSQL e as migrações.');
  process.exitCode = 1;
});
