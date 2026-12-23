const { randomBytes } = require('node:crypto');
const { existsSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { parse } = require('dotenv');

const root = path.resolve(__dirname, '..');
const envPath = path.join(root, '.env');
let contents = readFileSync(existsSync(envPath) ? envPath : path.join(root, '.env.example'), 'utf8');
const config = parse(contents);
let changed = !existsSync(envPath);

function fillMissing(key, value) {
  if (config[key]) return;
  const line = `${key}="${value}"`;
  const pattern = new RegExp(`^${key}=.*$`, 'm');
  contents = pattern.test(contents) ? contents.replace(pattern, line) : `${contents.trimEnd()}\n${line}\n`;
  config[key] = value;
  changed = true;
}

fillMissing('JWT_SECRET', randomBytes(32).toString('hex'));
fillMissing('SEED_ADMIN_EMAIL', 'admin@reserva.local');
fillMissing('SEED_ADMIN_PASSWORD', randomBytes(18).toString('base64url'));
fillMissing('SEED_ADMIN_NAME', 'Administrador Demo');
if (changed) writeFileSync(envPath, contents, { encoding: 'utf8', mode: 0o600 });
console.log('Configuração local pronta. Valores já configurados foram preservados.');
console.log('Após db:migrate e build, execute db:seed para criar o administrador.');
console.log('As credenciais ficam em SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD no arquivo .env, ignorado pelo Git.');
