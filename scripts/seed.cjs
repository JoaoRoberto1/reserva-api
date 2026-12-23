require('dotenv/config');
require('reflect-metadata');
const { PrismaPg } = require('@prisma/adapter-pg');
const { plainToInstance } = require('class-transformer');
const { validateSync } = require('class-validator');
const { PrismaClient, ResourceType, UserRole } = require('../dist/generated/prisma/client');
const { PasswordService } = require('../dist/auth/password.service');
const { RegisterDto } = require('../dist/auth/dto/register.dto');

const resources = [
  { code: 'SALA-01', name: 'Sala Horizonte', type: ResourceType.ROOM, location: 'Fortaleza · 1º andar', description: 'Sala de reuniões com mesa, monitor e quadro branco.' },
  { code: 'SALA-02', name: 'Sala Atlântico', type: ResourceType.ROOM, location: 'Fortaleza · 2º andar', description: 'Espaço para apresentações e encontros de equipe.' },
  { code: 'PROJETOR-01', name: 'Projetor portátil', type: ResourceType.EQUIPMENT, location: 'Fortaleza · Sala de equipamentos', description: 'Projetor com conexão HDMI para apresentações.' },
];

async function seedAdmin(prisma) {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email && !password) return;
  const admin = plainToInstance(RegisterDto, {
    name: process.env.SEED_ADMIN_NAME || 'Administrador Demo', email, password,
  });
  if (validateSync(admin, { whitelist: true, forbidNonWhitelisted: true }).length) {
    console.error('Confira SEED_ADMIN_NAME, SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD (12 a 128 caracteres).');
    throw new Error('Invalid administrator configuration.');
  }

  let existing = await prisma.user.findUnique({ where: { email: admin.email }, select: { role: true } });
  if (!existing) {
    existing = await prisma.user.upsert({
      where: { email: admin.email },
      update: {},
      create: {
        name: admin.name,
        email: admin.email,
        passwordHash: await new PasswordService().hash(admin.password),
        role: UserRole.ADMIN,
      },
      select: { role: true },
    });
  }
  if (existing.role !== UserRole.ADMIN) {
    console.error('O e-mail configurado já pertence a um usuário comum. Use outro e-mail para o administrador; nenhum perfil foi alterado.');
    throw new Error('Administrator email already belongs to a regular user.');
  }
  console.log('Administrador disponível. Senha e perfil de contas existentes foram preservados.');
}

async function seed() {
  if (!process.env.DATABASE_URL) throw new Error('Configure DATABASE_URL antes de executar o seed.');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    await seedAdmin(prisma);
    for (const resource of resources) {
      await prisma.resource.upsert({ where: { code: resource.code }, update: {}, create: resource });
    }
    console.log('Recursos de demonstração disponíveis. Cadastros existentes foram preservados.');
  } finally {
    await prisma.$disconnect();
  }
}

seed().catch(() => { console.error('Falha no seed. Confira a configuração local, a conexão, as migrações e execute npm run build antes de tentar novamente.'); process.exitCode = 1; });
