# Reserva API

Backend para gerenciar salas e equipamentos e, nas próximas etapas, reservar esses recursos sem conflitos de horário. O projeto é desenvolvido em pequenas entregas, com revisão a cada etapa.

**Etapa atual:** cadastro e consulta de recursos, persistência em PostgreSQL, validação de entradas, documentação OpenAPI e testes. Ainda não há criação de reservas, autenticação ou permissões.

## Tecnologias

- NestJS 12 e TypeScript 5.9 para a aplicação e os contratos HTTP.
- PostgreSQL 17 e Prisma 7 para persistência e migrações.
- Docker Compose para os bancos de desenvolvimento e de testes.
- Swagger/OpenAPI para explorar e executar requisições.
- Node.js Test Runner, Nest Testing e Supertest para os testes.

## Executar localmente

Requisitos: Node.js 24.11 ou superior, npm e Docker com suporte a Compose. Execute os comandos abaixo na raiz do repositório, com o Docker em funcionamento.

```powershell
npm ci
Copy-Item .env.example .env
npm run db:up
npm run db:migrate
npm run db:generate
npm run build
npm run db:seed
npm run dev
```

Use `npm ci` para instalar as versões registradas no `package-lock.json`. O comando `Copy-Item` é necessário apenas na primeira configuração; preserve seu `.env` se ele já existir.

O seed adiciona três recursos fictícios. Ele pode ser executado novamente sem duplicar esses registros ou sobrescrever alterações feitas neles.

| Serviço | Endereço |
| --- | --- |
| Documentação interativa | http://127.0.0.1:3003/docs |
| Documento OpenAPI em JSON | http://127.0.0.1:3003/docs-json |
| Verificação de saúde | http://127.0.0.1:3003/api/v1/health |
| PostgreSQL de desenvolvimento | `127.0.0.1:55432` |
| PostgreSQL descartável de testes | `127.0.0.1:55433` |

O Compose executa apenas o banco; a API roda pelo Node.js. Como esta etapa ainda não possui autenticação, a aplicação e as portas dos bancos ficam limitadas a `127.0.0.1`. As credenciais do `.env.example` são exclusivas da demonstração local e não devem ser usadas em produção.

## Revisar pelo Swagger

1. Abra `/docs` e execute `GET /api/v1/resources` para visualizar os dados fictícios.
2. Em `POST /api/v1/resources`, clique em **Try it out** e cadastre um recurso com um código novo.
3. Copie o `id` retornado e use-o em `GET /api/v1/resources/{id}` e `PATCH /api/v1/resources/{id}`.
4. Repita o cadastro com o mesmo código para conferir a resposta `409`.
5. Teste os filtros da listagem e envie um nome curto ou um PATCH vazio para conferir as validações.

Também há exemplos prontos em [docs/requests.http](docs/requests.http), compatíveis com clientes que executam arquivos HTTP. Substitua a variável `resourceId` pelo ID retornado ao cadastrar ou listar um recurso.

## Contrato da API

Prefixo: `/api/v1`.

| Método | Caminho | Comportamento |
| --- | --- | --- |
| `GET` | `/health` | Consulta a saúde da API. |
| `POST` | `/resources` | Cadastra um recurso; retorna `201`. |
| `GET` | `/resources` | Lista recursos com filtros e paginação. |
| `GET` | `/resources/{id}` | Consulta um recurso pelo UUID. |
| `PATCH` | `/resources/{id}` | Atualiza os campos informados de um recurso. |

Não há endpoint de exclusão nesta etapa. Use `active: false` para inativar um recurso.

### Recurso

| Campo | Regra |
| --- | --- |
| `id` | UUID gerado pela aplicação. |
| `code` | Único, de 2 a 32 caracteres; começa com letra ou número e aceita letras de `A` a `Z`, números, `_` e `-`. Espaços nas extremidades são removidos e letras são normalizadas para maiúsculas. |
| `name` | De 3 a 100 caracteres. |
| `type` | `ROOM` para sala ou `EQUIPMENT` para equipamento. |
| `location` | De 2 a 120 caracteres. |
| `description` | Opcional, aceita `null` ou texto de até 1.000 caracteres. |
| `active` | Booleano; `true` quando omitido no cadastro. |
| `createdAt` | Data de criação gerada pela aplicação. |
| `updatedAt` | Data da última atualização gerada pela aplicação. |

Exemplo de cadastro:

```json
{
  "code": "sala-demo-api",
  "name": "Sala de planejamento",
  "type": "ROOM",
  "location": "Fortaleza — segundo andar",
  "description": "Sala para reuniões da equipe, com monitor e quadro branco."
}
```

O código desse exemplo é armazenado como `SALA-DEMO-API`. No PATCH, envie apenas os campos que deseja alterar; `description: null` remove a descrição. Os campos `id`, `createdAt` e `updatedAt` não são editáveis pelo cliente.

### Filtros e paginação

| Parâmetro | Uso |
| --- | --- |
| `q` | Texto de 1 a 100 caracteres; busca por código, nome ou localização, sem diferenciar maiúsculas e minúsculas. |
| `type` | `ROOM` ou `EQUIPMENT`. |
| `active` | `true` ou `false`. |
| `page` | Página entre `1` e `1.000.000`; padrão `1`. |
| `limit` | Itens por página, de `1` a `50`; padrão `10`. |

Exemplo: `GET /api/v1/resources?type=ROOM&active=true&page=1&limit=10`.

A listagem retorna os recursos em `data` e os dados de paginação em `meta`:

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 0,
    "totalPages": 0
  }
}
```

### Respostas de erro

| Status | Situação |
| --- | --- |
| `400 Bad Request` | Dados ou parâmetros inválidos, UUID inválido ou PATCH vazio. |
| `404 Not Found` | O UUID é válido, mas o recurso não existe. |
| `409 Conflict` | O código informado já pertence a outro recurso. |

## Verificação

```powershell
npm run typecheck
npm test
npm run test:e2e
npm run build
```

`npm test` executa os testes unitários. `npm run test:e2e` prepara um PostgreSQL descartável na porta `55433`, aplica as migrações e executa os testes HTTP com Supertest. O runner utiliza configuração própria para testes e não altera os dados do banco de desenvolvimento na porta `55432`; mantenha o Docker em funcionamento para essa verificação.

O serviço de banco de testes pertence ao profile `test` do Compose e não é iniciado pelo comando de desenvolvimento `npm run db:up`.

Nesta etapa passaram 13 testes unitários e 13 cenários HTTP com PostgreSQL real, incluindo duas requisições simultâneas com o mesmo código. O build e a comparação entre schema e migração passaram. O Swagger foi conferido no Chromium, executando a listagem dos três exemplos; repetir o seed preservou os registros existentes.

O CLI, o cliente e o adapter do Prisma estão fixados na versão 7.10.1. Os overrides de `effect` e `mysql2` atualizam dependências transitivas do CLI para versões corrigidas, mantendo essa linha do Prisma.

## Próximas etapas

Após a revisão do cadastro de recursos:

1. Implementar disponibilidade, criação e cancelamento de reservas, com proteção contra sobreposição de horários e testes de concorrência.
2. Adicionar autenticação e permissões de usuário e administrador.
3. Preparar a aplicação para publicação e documentar a arquitetura final.

Essas funcionalidades ainda não estão implementadas. Não há interface de usuário final nem integração de pagamentos; o Swagger é a interface de documentação e revisão da API.
