# Reserva API

Backend para gerenciar salas e equipamentos e reservar esses recursos sem conflitos de horário, inclusive quando as solicitações chegam simultaneamente. Projeto de portfólio para execução e demonstração locais, sem hospedagem ou deploy.

**Etapa atual — 0.3.0:** autenticação com JWT, permissões de usuário e administrador e reservas vinculadas à identidade autenticada. A API mantém cadastro de recursos, disponibilidade, criação e cancelamento de reservas, validação de entradas, documentação OpenAPI e proteção contra sobreposição no PostgreSQL.

A preparação da demonstração inclui execução completa com Docker Compose e um workflow de integração contínua para verificar código, testes e build. A apresentação do projeto e o roteiro de capturas estão em [docs/portfolio.md](docs/portfolio.md).

<img src="docs/images/swagger-overview.webp" alt="Visão geral real do Swagger da Reserva API 0.3.0, com grupos de autenticação, recursos, disponibilidade e reservas." width="560">

Capturas da execução local: [visão geral do Swagger](docs/images/swagger-overview.webp), [consulta de recursos](docs/images/swagger-resources-response.webp) e [consulta de disponibilidade](docs/images/swagger-availability-response.webp). As duas consultas mostram respostas reais `200` de operações `GET`.

## Tecnologias

- NestJS 12 e TypeScript 5.9 para a aplicação e os contratos HTTP.
- PostgreSQL 17 e Prisma 7 para persistência e migrações.
- JWT para autenticação e Argon2id para o armazenamento de senhas como hashes.
- Docker e Docker Compose para executar a API e os bancos de desenvolvimento e de testes.
- Swagger/OpenAPI para explorar e executar requisições.
- Node.js Test Runner, Nest Testing e Supertest para os testes.
- GitHub Actions para a configuração de integração contínua, sem publicação.

## Executar localmente

Requisitos: Node.js 24.11 ou superior, npm e Docker com suporte a Compose. Execute os comandos abaixo na raiz do repositório, com o Docker em funcionamento.

Escolha uma das duas formas de executar a API. Ambas usam o mesmo banco local e o endereço `http://127.0.0.1:3003/docs`.

### API e banco com Docker Compose

```powershell
npm ci
npm run setup:local
npm run docker:up
npm run docker:seed
```

Se a API já estiver rodando com `npm run dev` ou `npm start`, encerre esse processo antes de executar `docker:up`: os dois modos usam a porta `3003`. Não é necessário parar ou recriar o PostgreSQL existente.

`docker:up` usa o profile `app`, constrói a imagem, aguarda o PostgreSQL, executa as migrações pelo serviço `migrate` e inicia o serviço `api`. A aplicação só começa após as migrações terminarem com sucesso. `docker:seed` executa o seed em um container temporário, usando as mesmas credenciais e o mesmo banco; os registros existentes são preservados.

Para encerrar a API em container:

```powershell
npm run docker:down
```

Esse comando para somente o serviço `api`; não remove o banco nem seu volume. Para executar a API pelo Node.js depois, siga os passos do modo Node abaixo, incluindo a geração do cliente Prisma e o build: `docker:up` compila dentro da imagem e não cria `dist` no computador. Para aplicar alterações no código ao modo Docker, execute novamente `npm run docker:up`, que reconstrói a imagem.

### API pelo Node.js e banco com Docker

```powershell
npm ci
npm run setup:local
npm run db:up
npm run db:migrate
npm run db:generate
npm run build
npm run db:seed
npm run dev
```

Se o serviço `api` do Compose estiver rodando, execute `npm run docker:down` antes de iniciar este modo. `npm run dev` mantém o processo de desenvolvimento com recompilação; `npm start` executa o build já gerado.

### Configuração e dados de demonstração

Use `npm ci` para instalar as versões registradas no `package-lock.json`. O comando `setup:local` cria o `.env` a partir do exemplo, caso ainda não exista, e preenche somente os valores ausentes ou vazios de `JWT_SECRET` e das variáveis `SEED_ADMIN_*`. Ele gera um segredo JWT e uma senha aleatórios, preserva configurações existentes e não imprime os segredos. O `.env` é ignorado pelo Git.

O seed adiciona três recursos fictícios e pode ser executado novamente sem duplicá-los ou sobrescrever alterações feitas neles. Com as variáveis `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` e, opcionalmente, `SEED_ADMIN_NAME` configuradas, também cria uma conta `ADMIN`. As credenciais geradas pelo `setup:local` ficam nessas variáveis do `.env`; use-as para fazer login pelo Swagger.

Criar um administrador é opcional: sem essas credenciais, o seed cria somente recursos. A senha deve ter de 12 a 128 caracteres; o nome padrão, quando omitido, é `Administrador Demo`. O `setup:local` preenche o e-mail `admin@reserva.local` e o nome `Administrador Demo` quando estiverem vazios. Repetir o seed não altera nome, senha ou papel de contas existentes e não promove uma conta `USER`; escolha um e-mail ainda não cadastrado para criar o administrador.

Se você já executou as etapas anteriores, mantenha o `.env` e o banco existentes. No modo Docker, repita a sequência `npm ci`, `npm run setup:local`, `npm run docker:up` e `npm run docker:seed`. Para continuar pelo Node.js, atualize as dependências, complete a configuração local, aplique as migrações e reinicie a API:

```powershell
npm ci
npm run setup:local
npm run db:migrate
npm run db:generate
npm run build
npm run db:seed
npm run dev
```

A migração de autenticação preserva os recursos e as reservas. Reservas criadas antes desta etapa continuam com `ownerId: null`, acessíveis somente a administradores; não são atribuídas automaticamente a alguém pelo nome do solicitante. Se confirmadas, continuam ocupando seus horários.

Para configurar manualmente, copie o `.env.example` somente se não houver `.env` e preencha `JWT_SECRET` com um segredo aleatório exclusivo de pelo menos 32 caracteres. Preserve esse segredo entre reinícios; trocá-lo invalida os tokens emitidos anteriormente. O arquivo de exemplo deixa o segredo e as credenciais de administrador vazios.

`db:migrate` executa `prisma migrate deploy`. A migração de reservas contém SQL específico do PostgreSQL para impedir sobreposições; use as migrações versionadas, sem substituir esse fluxo por `prisma db push` ou resetar o banco. Os detalhes estão em [docs/architecture.md](docs/architecture.md).

| Serviço | Endereço |
| --- | --- |
| Documentação interativa | http://127.0.0.1:3003/docs |
| Documento OpenAPI em JSON | http://127.0.0.1:3003/docs-json |
| Verificação de saúde | http://127.0.0.1:3003/api/v1/health |
| PostgreSQL de desenvolvimento | `127.0.0.1:55432` |
| PostgreSQL descartável de testes | `127.0.0.1:55433` |

A aplicação permanece local nos dois modos. A porta da API publicada pelo Docker é `127.0.0.1:3003`; dentro do container, ela escuta em `0.0.0.0` somente com `CONTAINERIZED=true`. Essa configuração permite a comunicação do Docker sem expor a API na rede do computador. As portas dos bancos também ficam limitadas a `127.0.0.1`. As credenciais de banco do `.env.example` são exclusivas desse ambiente.

O `.env` fornece configurações em tempo de execução. Ele não é copiado para a imagem nem enviado ao Git, e os segredos não são argumentos de build. A imagem executa a API com usuário sem privilégios de root.

## Revisar pelo Swagger

1. Abra `/docs` e execute `POST /api/v1/auth/register` com nome, e-mail e senha de demonstração. O cadastro cria um usuário com papel `USER` e retorna `accessToken` e os dados públicos da conta. Para uma conta existente, use `POST /api/v1/auth/login`.
2. Clique em **Authorize**, cole somente o valor de `accessToken`, sem o prefixo `Bearer`, e confirme. O Swagger acrescenta esse prefixo às requisições protegidas. Confira sua identidade em `GET /api/v1/auth/me`.
3. Execute `GET /api/v1/resources?active=true` e copie o `id` de um recurso do seed. Em `GET /api/v1/resources/{id}/availability`, consulte um intervalo futuro em ISO 8601 com fuso horário.
4. Em `POST /api/v1/reservations`, informe apenas `resourceId`, `title`, `startsAt` e `endsAt`. O dono e o nome do solicitante vêm da conta autenticada. Guarde o `id` da reserva retornada com status `CONFIRMED`.
5. Repita a criação com um horário sobreposto para conferir a resposta `409`. Consulte a disponibilidade para ver `available: false` e `reason: "OVERLAP"`.
6. Execute `POST /api/v1/reservations/{id}/cancel`: a reserva passa a `CANCELLED`, permanece no histórico e libera o intervalo. Repetir o cancelamento retorna a mesma reserva.
7. Consulte sua listagem em `GET /api/v1/reservations`. Uma segunda conta `USER` não vê essas reservas e recebe `404` ao tentar consultá-las ou cancelá-las pelo ID. Entre como administrador para consultar todas as reservas e cadastrar ou editar recursos.

O token expira após 15 minutos. Faça login novamente e substitua o token no **Authorize** quando receber `401` por expiração. Esta etapa não possui refresh token, logout no servidor ou recuperação de senha.

Também há exemplos em [docs/requests.http](docs/requests.http), compatíveis com clientes que executam arquivos HTTP. Cole os tokens nos campos indicados, substitua os UUIDs pelos IDs retornados e escolha um intervalo futuro. Os valores de senha e e-mail dos exemplos são fictícios e exclusivos da demonstração local.

Para criar uma reserva pelo PowerShell usando datas futuras, copie um token válido do cadastro ou login:

```powershell
$reservaBaseUrl = 'http://127.0.0.1:3003/api/v1'
$reservaToken = Read-Host 'Cole o accessToken'
$reservaHeaders = @{ Authorization = "Bearer $reservaToken" }
$reservaResources = Invoke-RestMethod "$reservaBaseUrl/resources?active=true&page=1&limit=10" -Headers $reservaHeaders
$reservaResourceId = $reservaResources.data[0].id
if (-not $reservaResourceId) { throw 'Cadastre um recurso ativo antes de continuar.' }
$reservaStart = [DateTimeOffset]::UtcNow.AddDays(2)
$reservaEnd = $reservaStart.AddHours(1)
$reservaPayload = @{
  resourceId = $reservaResourceId
  title = 'Planejamento da equipe'
  startsAt = $reservaStart.ToString("yyyy-MM-dd'T'HH:mm:ss.fffzzz")
  endsAt = $reservaEnd.ToString("yyyy-MM-dd'T'HH:mm:ss.fffzzz")
} | ConvertTo-Json
$reservaCreated = Invoke-RestMethod -Method Post -Uri "$reservaBaseUrl/reservations" -Headers $reservaHeaders -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($reservaPayload))
$reservaCreated
```

Executar novamente apenas a última requisição, usando o mesmo `$reservaPayload`, demonstra o conflito de horário. Para cancelar: `Invoke-RestMethod -Method Post -Uri "$reservaBaseUrl/reservations/$($reservaCreated.id)/cancel" -Headers $reservaHeaders`.

## Contrato da API

Prefixo: `/api/v1`. Rotas protegidas recebem o cabeçalho `Authorization: Bearer <accessToken>`.

| Método | Caminho | Acesso e comportamento |
| --- | --- | --- |
| `GET` | `/health` | Público; consulta a saúde da API. |
| `POST` | `/auth/register` | Público; cria uma conta `USER` e emite token, com status `201`. |
| `POST` | `/auth/login` | Público; autentica e emite token, com status `200`. |
| `GET` | `/auth/me` | Autenticado; retorna `id`, `name`, `email` e `role`. |
| `POST` | `/resources` | `ADMIN`; cadastra um recurso, com status `201`. |
| `GET` | `/resources` | `USER` ou `ADMIN`; lista recursos com filtros e paginação. |
| `GET` | `/resources/{id}` | `USER` ou `ADMIN`; consulta um recurso pelo UUID. |
| `PATCH` | `/resources/{id}` | `ADMIN`; atualiza os campos informados de um recurso. |
| `GET` | `/resources/{id}/availability` | `USER` ou `ADMIN`; consulta a disponibilidade de um intervalo futuro. |
| `POST` | `/reservations` | `USER` ou `ADMIN`; cria uma reserva para a conta autenticada, com status `201`. |
| `GET` | `/reservations` | `USER` lista somente as próprias reservas; `ADMIN` lista todas. |
| `GET` | `/reservations/{id}` | Dono ou `ADMIN`; consulta uma reserva pelo UUID. |
| `POST` | `/reservations/{id}/cancel` | Dono ou `ADMIN`; cancela antes do início, com status `200`. Não recebe corpo. |

O Swagger (`/docs`) e o documento OpenAPI (`/docs-json`) são públicos. Não há endpoint de exclusão nesta etapa. Use `active: false` para inativar um recurso; isso impede novas reservas, mas preserva as existentes. Reservas canceladas também permanecem no histórico.

### Autenticação

| Campo do cadastro | Regra |
| --- | --- |
| `name` | De 3 a 100 caracteres; espaços nas extremidades são removidos. |
| `email` | E-mail válido; espaços nas extremidades são removidos e letras são normalizadas para minúsculas. Deve ser único. |
| `password` | De 12 a 128 caracteres; não é retornada nas respostas nem armazenada em texto puro. |

O login recebe `email` e `password`. Cadastro e login retornam:

```json
{
  "accessToken": "<token emitido pela API>",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "user": {
    "id": "123e4567-e89b-42d3-a456-426614174002",
    "name": "Pessoa de demonstração",
    "email": "pessoa@example.com",
    "role": "USER"
  }
}
```

O cliente não escolhe o papel no cadastro; enviar `role` ou outros campos extras retorna `400`. Credenciais inválidas no login recebem a mesma resposta `401`, sem indicar se o e-mail está cadastrado.

Cadastro e login têm limites por IP: respectivamente **5 e 10 requisições por minuto**. O excesso retorna `429`. Os contadores ficam em memória, por processo, e reiniciam com a aplicação; não são compartilhados entre instâncias. O servidor não confia em cabeçalhos de proxy nesta configuração local.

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

Exemplo de cadastro, com token de administrador:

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
| `startsAt` | Data futura em ISO 8601, com segundos e fuso `Z` ou offset `±HH:MM`. |
| `endsAt` | Mesmo formato de `startsAt`; deve ser posterior ao início. |

`ownerId` e `requesterName` são preenchidos pelo servidor a partir da identidade autenticada. Enviar esses campos no corpo retorna `400`. Mesmo administradores criam reservas em nome da própria conta nesta etapa.

As datas aceitam até três casas decimais nos segundos, por exemplo `2030-01-10T10:00:00Z` ou `2030-01-10T07:00:00.000-03:00`. Substitua esses valores por datas futuras ao testar. Datas sem fuso ou sem segundos não são aceitas. A resposta normaliza os instantes para UTC.

A resposta inclui `id`, os campos de cadastro, `ownerId`, `requesterName`, `status: "CONFIRMED"`, `cancelledAt: null`, `createdAt` e `updatedAt`. O cliente não define status nem os campos gerados pela aplicação. Ao cancelar, o status passa a `CANCELLED` e `cancelledAt` registra o momento da operação.

Regras de horário e acesso:

- O intervalo inclui o início e exclui o fim: uma reserva das 10h às 11h permite outra das 11h às 12h.
- Reservas confirmadas do mesmo recurso não podem se sobrepor, mesmo em requisições simultâneas. O conflito retorna `409`.
- Recursos diferentes podem ser reservados no mesmo intervalo.
- Cancelar libera o horário sem excluir a reserva. O cancelamento é idempotente: repetir a operação retorna a reserva já cancelada.
- Uma reserva confirmada que já começou não pode ser cancelada; a resposta é `409`.
- Usuários comuns consultam e cancelam somente as próprias reservas. Para eles, uma reserva de outra pessoa ou sem dono recebe `404`, assim como um ID inexistente.
- Administradores podem consultar e cancelar qualquer reserva, respeitando as mesmas regras de horário.

`GET /reservations` aceita `resourceId` (UUID), `status` (`CONFIRMED` ou `CANCELLED`) e os mesmos limites de `page` e `limit` da listagem de recursos. A resposta também usa `data` e `meta`, com reservas ordenadas pelo início e, em caso de empate, pelo ID, ambos em ordem crescente. A paginação e a contagem consideram apenas as reservas que a conta pode acessar.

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

A consulta considera todas as reservas confirmadas do recurso, inclusive as de outros usuários e as legadas sem dono, sem retornar a identidade ou os dados dessas reservas. Ela não bloqueia nem guarda a vaga. Outra solicitação pode reservar o horário antes de você confirmar; a criação revalida as regras e o banco garante a ausência de sobreposição.

### Respostas de erro

| Status | Situação |
| --- | --- |
| `400 Bad Request` | Dados ou parâmetros inválidos, campos extras, UUID inválido, PATCH vazio ou intervalo inválido/passado. |
| `401 Unauthorized` | Credenciais de login inválidas ou token ausente, inválido ou expirado em uma rota protegida. |
| `403 Forbidden` | Conta autenticada sem papel `ADMIN` tenta cadastrar ou editar recursos. |
| `404 Not Found` | Recurso ou reserva inexistente; também usado para reservas fora do acesso da conta autenticada. |
| `409 Conflict` | E-mail ou código de recurso duplicado, recurso inativo no cadastro da reserva, sobreposição de reservas ou tentativa de cancelar uma reserva confirmada já iniciada. |
| `429 Too Many Requests` | Limite de cadastro ou login por IP excedido. |

## Verificação

```powershell
npm run typecheck
npm test
npm run test:e2e
npm run build
```

`npm test` executa os testes unitários. `npm run test:e2e` prepara um PostgreSQL descartável na porta `55433`, aplica as migrações e executa os testes HTTP com Supertest. O runner utiliza configuração própria para testes e não altera os dados do banco de desenvolvimento na porta `55432`; mantenha o Docker em funcionamento para essa verificação.

O serviço de banco de testes pertence ao profile `test` do Compose e não é iniciado pelo comando de desenvolvimento `npm run db:up`.

Na verificação local da versão 0.3.0, passaram 38 testes unitários e 50 cenários de integração com PostgreSQL real (o Node também conta os três agrupadores, exibindo 53 no total E2E). A cobertura inclui autenticação, permissões, isolamento entre usuários, reservas legadas, limites de tentativas, configuração do ambiente e proteção contra conflitos de horário. A checagem de tipos e o build local também passaram.

As imagens Docker foram compiladas com Node.js 24.24.0. API e PostgreSQL ficaram saudáveis, sem migrações pendentes. A execução de `docker:seed` preservou o banco de demonstração com um administrador, três recursos e nenhuma reserva. As capturas do Swagger registram a aplicação em execução e respostas reais de consultas.

### Integração contínua

O workflow em [.github/workflows/ci.yml](.github/workflows/ci.yml) configura as verificações com Node.js 24: instalação das dependências, checagem de tipos, testes unitários, testes de integração com PostgreSQL real, build da API e construção das imagens Docker. Ele não publica imagens, não hospeda a API e não faz deploy.

Os resultados registrados acima são locais. Consulte a aba [Actions](https://github.com/JoaoRoberto1/reserva-api/actions) do repositório para verificar o estado de cada execução remota após um push.

O CLI, o cliente e o adapter do Prisma estão fixados na versão 7.10.1. Os overrides de `effect` e `mysql2` atualizam dependências transitivas do CLI para versões corrigidas, mantendo essa linha do Prisma.

## Escopo da demonstração

O projeto termina como demonstração local de backend para portfólio. Não haverá hospedagem ou deploy. Não há interface de usuário final, integração de pagamentos, recuperação de senha, refresh token ou revogação individual de tokens; o Swagger é a interface de documentação e revisão da API.

A arquitetura atual, o controle de acesso e a proteção contra conflitos estão descritos em [docs/architecture.md](docs/architecture.md). Os textos em português e inglês para apresentar o projeto e o roteiro de evidências visuais estão em [docs/portfolio.md](docs/portfolio.md).
