# Reserva API

Backend para gerenciar salas e equipamentos e reservar esses recursos sem conflitos de horário, inclusive quando as solicitações chegam simultaneamente. O projeto é desenvolvido em pequenas entregas, com revisão a cada etapa.

**Etapa atual — 0.2.0:** cadastro de recursos, consulta de disponibilidade, criação, consulta e cancelamento de reservas, com proteção contra sobreposição no PostgreSQL. A API possui validação de entradas, documentação OpenAPI e testes. Autenticação e permissões ficam para a próxima etapa.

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

Se você já executou a primeira etapa, mantenha o `.env` e o banco existentes. Com o Docker em funcionamento, aplique a nova migração e reinicie a API:

```powershell
npm run db:migrate
npm run db:generate
npm run build
npm run dev
```

`db:migrate` executa `prisma migrate deploy`. A migração de reservas contém SQL específico do PostgreSQL para impedir sobreposições; use as migrações versionadas, sem substituir esse fluxo por `prisma db push` ou resetar o banco. Os detalhes estão em [docs/architecture.md](docs/architecture.md).

| Serviço | Endereço |
| --- | --- |
| Documentação interativa | http://127.0.0.1:3003/docs |
| Documento OpenAPI em JSON | http://127.0.0.1:3003/docs-json |
| Verificação de saúde | http://127.0.0.1:3003/api/v1/health |
| PostgreSQL de desenvolvimento | `127.0.0.1:55432` |
| PostgreSQL descartável de testes | `127.0.0.1:55433` |

O Compose executa apenas o banco; a API roda pelo Node.js. Como esta etapa ainda não possui autenticação, a aplicação e as portas dos bancos ficam limitadas a `127.0.0.1`. As credenciais do `.env.example` são exclusivas da demonstração local e não devem ser usadas em produção.

## Revisar pelo Swagger

1. Abra `/docs`, execute `GET /api/v1/resources?active=true` e copie o `id` de um recurso.
2. Em `GET /api/v1/resources/{id}/availability`, consulte um intervalo futuro, com início e fim no formato ISO 8601 com fuso horário.
3. Em `POST /api/v1/reservations`, informe esse recurso, um título, o nome do solicitante e o intervalo. Guarde o `id` da reserva retornada com status `CONFIRMED`.
4. Repita a criação com um horário sobreposto para conferir a resposta `409`. Consulte a disponibilidade para ver `available: false` e `reason: "OVERLAP"`.
5. Execute `POST /api/v1/reservations/{id}/cancel`: a reserva passa a `CANCELLED`, permanece no histórico e libera o intervalo. Repetir o cancelamento retorna a mesma reserva.
6. Consulte a disponibilidade novamente e confira a listagem em `GET /api/v1/reservations`, com os filtros `resourceId` e `status`.

Também há exemplos em [docs/requests.http](docs/requests.http), compatíveis com clientes que executam arquivos HTTP. Substitua `resourceId` pelo ID de um recurso, `reservationId` pelo ID de uma reserva e as datas por um intervalo futuro. Os exemplos usam dados fictícios; `requesterName` ainda não representa um usuário autenticado.

Para gerar datas futuras e criar uma reserva pelo PowerShell:

```powershell
$reservaBaseUrl = 'http://127.0.0.1:3003/api/v1'
$reservaResources = Invoke-RestMethod "$reservaBaseUrl/resources?active=true&page=1&limit=10"
$reservaResourceId = $reservaResources.data[0].id
if (-not $reservaResourceId) { throw 'Cadastre um recurso ativo antes de continuar.' }
$reservaStart = [DateTimeOffset]::UtcNow.AddDays(2)
$reservaEnd = $reservaStart.AddHours(1)
$reservaPayload = @{
  resourceId = $reservaResourceId
  title = 'Planejamento da equipe'
  requesterName = 'Pessoa de demonstração'
  startsAt = $reservaStart.ToString("yyyy-MM-dd'T'HH:mm:ss.fffzzz")
  endsAt = $reservaEnd.ToString("yyyy-MM-dd'T'HH:mm:ss.fffzzz")
} | ConvertTo-Json
$reservaCreated = Invoke-RestMethod -Method Post -Uri "$reservaBaseUrl/reservations" -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($reservaPayload))
$reservaCreated
```

Executar novamente apenas a última requisição, usando o mesmo `$reservaPayload`, demonstra o conflito de horário. Para cancelar: `Invoke-RestMethod -Method Post -Uri "$reservaBaseUrl/reservations/$($reservaCreated.id)/cancel"`.

## Contrato da API

Prefixo: `/api/v1`.

| Método | Caminho | Comportamento |
| --- | --- | --- |
| `GET` | `/health` | Consulta a saúde da API. |
| `POST` | `/resources` | Cadastra um recurso; retorna `201`. |
| `GET` | `/resources` | Lista recursos com filtros e paginação. |
| `GET` | `/resources/{id}` | Consulta um recurso pelo UUID. |
| `PATCH` | `/resources/{id}` | Atualiza os campos informados de um recurso. |
| `GET` | `/resources/{id}/availability` | Consulta a disponibilidade de um intervalo futuro. |
| `POST` | `/reservations` | Cria uma reserva confirmada; retorna `201`. |
| `GET` | `/reservations` | Lista reservas com filtros e paginação. |
| `GET` | `/reservations/{id}` | Consulta uma reserva pelo UUID. |
| `POST` | `/reservations/{id}/cancel` | Cancela uma reserva antes do início; retorna `200`. Não recebe corpo. |

Não há endpoint de exclusão nesta etapa. Use `active: false` para inativar um recurso; isso impede novas reservas, mas preserva as existentes. Reservas canceladas também permanecem no histórico.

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

### Filtros de recursos e paginação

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

### Reserva

| Campo no cadastro | Regra |
| --- | --- |
| `resourceId` | UUID de um recurso existente e ativo. |
| `title` | De 3 a 120 caracteres. |
| `requesterName` | De 3 a 100 caracteres; identificação informada pelo cliente nesta etapa. |
| `startsAt` | Data futura em ISO 8601, com segundos e fuso `Z` ou offset `±HH:MM`. |
| `endsAt` | Mesmo formato de `startsAt`; deve ser posterior ao início. |

As datas aceitam até três casas decimais nos segundos, por exemplo `2030-01-10T10:00:00Z` ou `2030-01-10T07:00:00.000-03:00`. Substitua esses valores por datas futuras ao testar. Datas sem fuso ou sem segundos não são aceitas. A resposta normaliza os instantes para UTC.

A resposta inclui `id`, os campos de cadastro, `status: "CONFIRMED"`, `cancelledAt: null`, `createdAt` e `updatedAt`. O cliente não define status nem os campos gerados pela aplicação. Ao cancelar, o status passa a `CANCELLED` e `cancelledAt` registra o momento da operação.

Regras de horário:

- O intervalo inclui o início e exclui o fim: uma reserva das 10h às 11h permite outra das 11h às 12h.
- Reservas confirmadas do mesmo recurso não podem se sobrepor, mesmo em requisições simultâneas. O conflito retorna `409`.
- Recursos diferentes podem ser reservados no mesmo intervalo.
- Cancelar libera o horário sem excluir a reserva. O cancelamento é idempotente: repetir a operação retorna a reserva já cancelada.
- Uma reserva confirmada que já começou não pode ser cancelada; a resposta é `409`.

`GET /reservations` aceita `resourceId` (UUID), `status` (`CONFIRMED` ou `CANCELLED`) e os mesmos limites de `page` e `limit` da listagem de recursos. A resposta também usa `data` e `meta`, com reservas ordenadas pelo início e, em caso de empate, pelo ID, ambos em ordem crescente.

### Disponibilidade

`GET /resources/{id}/availability?startsAt=2030-01-10T10:00:00Z&endsAt=2030-01-10T11:00:00Z` recebe o mesmo intervalo futuro exigido no cadastro. Ao enviar offsets positivos na URL, codifique `+` como `%2B` ou use `Z`.

```json
{
  "resourceId": "123e4567-e89b-42d3-a456-426614174000",
  "startsAt": "2030-01-10T10:00:00.000Z",
  "endsAt": "2030-01-10T11:00:00.000Z",
  "available": true,
  "reason": "AVAILABLE"
}
```

| `reason` | Significado |
| --- | --- |
| `AVAILABLE` | Recurso ativo e sem reserva confirmada sobreposta; `available: true`. |
| `OVERLAP` | Existe uma reserva confirmada sobreposta; `available: false`. |
| `RESOURCE_INACTIVE` | O recurso está inativo; `available: false`. |

A consulta não bloqueia nem guarda a vaga. Outra solicitação pode reservar o horário antes de você confirmar; a criação revalida as regras e o banco garante a ausência de sobreposição.

### Respostas de erro

| Status | Situação |
| --- | --- |
| `400 Bad Request` | Dados ou parâmetros inválidos, UUID inválido, PATCH vazio ou intervalo inválido/passado. |
| `404 Not Found` | O UUID é válido, mas o recurso ou a reserva consultada não existe. |
| `409 Conflict` | Código de recurso duplicado, recurso inativo no cadastro da reserva, sobreposição de reservas ou tentativa de cancelar uma reserva confirmada já iniciada. |

## Verificação

```powershell
npm run typecheck
npm test
npm run test:e2e
npm run build
```

`npm test` executa os testes unitários. `npm run test:e2e` prepara um PostgreSQL descartável na porta `55433`, aplica as migrações e executa os testes HTTP com Supertest. O runner utiliza configuração própria para testes e não altera os dados do banco de desenvolvimento na porta `55432`; mantenha o Docker em funcionamento para essa verificação.

O serviço de banco de testes pertence ao profile `test` do Compose e não é iniciado pelo comando de desenvolvimento `npm run db:up`.

Na versão 0.2.0, passaram 26 testes unitários e 33 cenários de integração com PostgreSQL real (o Node também contabiliza os dois testes que agrupam os cenários, mostrando 35 no total E2E). A cobertura inclui recursos, validação de intervalos e fusos, disponibilidade, cancelamento, requisições simultâneas e gravações diretas no banco que tentam violar a restrição de sobreposição. A checagem de tipos e o build também passaram.

O CLI, o cliente e o adapter do Prisma estão fixados na versão 7.10.1. Os overrides de `effect` e `mysql2` atualizam dependências transitivas do CLI para versões corrigidas, mantendo essa linha do Prisma.

## Próximas etapas

Após a revisão das reservas:

1. Adicionar autenticação e permissões de usuário e administrador, associando as reservas a usuários autenticados.
2. Preparar a aplicação para publicação e revisar a configuração do ambiente.

Essas funcionalidades ainda não estão implementadas. Não há interface de usuário final nem integração de pagamentos; o Swagger é a interface de documentação e revisão da API. A arquitetura atual e a proteção contra conflitos estão descritas em [docs/architecture.md](docs/architecture.md).
