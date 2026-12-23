export function getEnvironment() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Configure DATABASE_URL no arquivo .env.');
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL deve ser uma URL válida do PostgreSQL.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2) {
    throw new Error('DATABASE_URL deve identificar um banco PostgreSQL.');
  }

  const rawPort = process.env.PORT ?? '3003';
  if (!/^\d+$/.test(rawPort) || Number(rawPort) < 1 || Number(rawPort) > 65535) {
    throw new Error('PORT deve ser um número inteiro entre 1 e 65535.');
  }
  const host = process.env.HOST ?? '127.0.0.1';
  const containerHost = process.env.CONTAINERIZED === 'true' && host === '0.0.0.0';
  if (!['127.0.0.1', 'localhost', '::1'].includes(host) && !containerHost) {
    throw new Error('Use HOST local (127.0.0.1, localhost ou ::1), ou 0.0.0.0 somente com CONTAINERIZED=true no Docker.');
  }
  return { databaseUrl, port: Number(rawPort), host };
}
