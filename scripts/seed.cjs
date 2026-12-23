require('dotenv/config');
const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient, ResourceType } = require('../dist/generated/prisma/client');

const resources = [
  { code: 'SALA-01', name: 'Sala Horizonte', type: ResourceType.ROOM, location: 'Fortaleza · 1º andar', description: 'Sala de reuniões com mesa, monitor e quadro branco.' },
  { code: 'SALA-02', name: 'Sala Atlântico', type: ResourceType.ROOM, location: 'Fortaleza · 2º andar', description: 'Espaço para apresentações e encontros de equipe.' },
  { code: 'PROJETOR-01', name: 'Projetor portátil', type: ResourceType.EQUIPMENT, location: 'Fortaleza · Sala de equipamentos', description: 'Projetor com conexão HDMI para apresentações.' },
];

async function seed() {
  if (!process.env.DATABASE_URL) throw new Error('Configure DATABASE_URL antes de executar o seed.');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    for (const resource of resources) {
      await prisma.resource.upsert({ where: { code: resource.code }, update: {}, create: resource });
    }
    console.log('Recursos de demonstração disponíveis. Cadastros existentes foram preservados.');
  } finally {
    await prisma.$disconnect();
  }
}

seed().catch(() => { console.error('Falha no seed. Confira a conexão, a migração e execute npm run build antes de tentar novamente.'); process.exitCode = 1; });
