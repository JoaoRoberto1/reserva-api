# Arquitetura da Reserva API

A versão 0.3.0 reúne autenticação, cadastro de recursos e reservas em uma aplicação NestJS com PostgreSQL. O Swagger documenta e executa os endpoints; não há frontend nesta etapa. Usuários autenticados gerenciam as próprias reservas, enquanto administradores também mantêm os recursos e acessam todas as reservas.

```mermaid
flowchart LR
    Client[Swagger ou cliente HTTP] --> Auth[Autenticação e permissões]
    Auth --> Controller[Controllers e DTOs]
    Controller --> Service[Serviços de recursos e reservas]
    Service --> Prisma[Prisma e transações]
    Prisma --> Database[(PostgreSQL)]
    Database --- Constraint[Restrição de exclusão de horários]
```

Os controllers definem as rotas e o contrato OpenAPI. Os DTOs validam os campos, filtros e formatos. Os serviços aplicam as regras de negócio e coordenam o acesso ao banco. A validação da aplicação fornece respostas úteis ao cliente; a integridade das reservas também é protegida no PostgreSQL.

## Identidade e controle de acesso

O cadastro público recebe nome, e-mail e senha e cria exclusivamente contas `USER`. O e-mail é normalizado para minúsculas e possui unicidade no banco. O cliente não pode enviar um papel, um identificador de dono ou campos adicionais para escolher permissões. Uma conta `ADMIN` pode ser criada pelo seed local opcional, somente para um e-mail que ainda não exista; executar o seed novamente não promove contas nem redefine senhas existentes.

As senhas são armazenadas como hashes Argon2id, com memória de 19.456 KiB, duas iterações e paralelismo 1. Cadastro e login retornam os dados públicos da conta e um JWT de acesso assinado com HS256, válido por 900 segundos. O segredo vem de `JWT_SECRET` no ambiente e deve ter pelo menos 32 caracteres. Ele não é versionado e não aparece nas respostas.

O cliente envia `Authorization: Bearer <accessToken>` nas rotas protegidas. A aplicação verifica o token e utiliza a identidade autenticada para aplicar as permissões. `GET /auth/me` retorna somente `id`, `name`, `email` e `role`. Login inválido recebe uma resposta genérica, sem diferenciar e-mail inexistente de senha incorreta. Hashes de senha não são expostos pela API.

Cadastro e login têm limites por IP de 5 e 10 requisições por minuto, respectivamente, com resposta `429` quando excedidos. Os contadores ficam na memória de cada processo e são reiniciados com ele. A configuração local não habilita confiança em cabeçalhos de proxy. Uma publicação com proxy ou múltiplas instâncias exigirá revisão explícita dessa configuração e do armazenamento dos contadores.

| Operação | `USER` | `ADMIN` |
| --- | --- | --- |
| Ler recursos e disponibilidade | Permitido | Permitido |
| Criar ou atualizar recursos | Negado com `403` | Permitido |
| Criar reserva | Para a própria conta | Para a própria conta |
| Listar, consultar ou cancelar reservas | Apenas as próprias | Todas, inclusive legadas sem dono |

Todas as rotas de recursos, disponibilidade e reservas exigem autenticação. Saúde, cadastro, login e documentação OpenAPI permanecem públicos. A ausência ou invalidade do token retorna `401`.

A propriedade das reservas é verificada também nas consultas e nos serviços: a lista e sua contagem consideram apenas registros acessíveis à conta. Uma reserva fora desse acesso retorna `404` na consulta individual ou no cancelamento, inclusive quando já está cancelada. Ser administrador não permite cancelar uma reserva confirmada que já começou.

## Modelo e intervalos

Um recurso representa uma sala ou um equipamento. Cada reserva pertence a um recurso e contém título, dono, nome do solicitante, início, fim e status `CONFIRMED` ou `CANCELLED`. Nas novas reservas, `ownerId` e `requesterName` vêm da conta autenticada; o nome fica registrado no momento da criação. O cliente não define esses campos no corpo da requisição. O cancelamento registra `cancelledAt` e mantém o registro no histórico. Inativar um recurso bloqueia novas reservas, preservando as anteriores.

A associação com o usuário aceita `ownerId: null` para preservar reservas anteriores à autenticação. Não há associação automática por `requesterName`, pois esse nome era informado livremente pelo cliente. Apenas administradores acessam essas reservas legadas; elas continuam participando da disponibilidade e da restrição de sobreposição quando confirmadas.

As datas são recebidas com fuso explícito e armazenadas como instantes em `timestamptz`. A criação exige início futuro e fim posterior ao início. Os intervalos usam a convenção `[início, fim)`: incluem o instante inicial e excluem o final. Assim, 10h–11h e 11h–12h podem ocupar o mesmo recurso, mas 10h–11h e 10h30–11h30 não podem.

## Por que a checagem de disponibilidade não basta

Duas requisições podem consultar o mesmo intervalo antes de qualquer uma concluir a reserva. Por isso, `GET /resources/{id}/availability` é apenas uma consulta: não bloqueia nem guarda o horário. Uma resposta `AVAILABLE` pode mudar antes do `POST /reservations`. A consulta considera reservas de todos os usuários e as legadas sem dono, mas retorna somente o resultado da disponibilidade, sem os dados de quem reservou.

Na criação, a aplicação abre uma transação, bloqueia a linha do recurso com `SELECT ... FOR NO KEY UPDATE` e verifica novamente seu estado e o intervalo. Esse bloqueio coordena a criação com atualizações do recurso, inclusive a inativação, sem bloquear a leitura da chave estrangeira por outras inserções. Solicitações para recursos diferentes continuam independentes.

A garantia final contra reservas sobrepostas está na restrição `reservations_no_overlap`, criada com `EXCLUDE USING gist` e a extensão `btree_gist`. Ela combina a igualdade do identificador do recurso com a sobreposição do intervalo e considera apenas reservas `CONFIRMED`. Isso também impede conflitos em gravações que não passem pela checagem prévia da aplicação. Um conflito de horário é apresentado ao cliente como `409 Conflict`.

As escolhas de intervalo e bloqueio seguem a documentação do PostgreSQL sobre [restrições em intervalos](https://www.postgresql.org/docs/17/rangetypes.html#RANGETYPES-CONSTRAINT) e [bloqueios de linha](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS).

No cancelamento, a transação bloqueia a linha da reserva. Uma reserva confirmada que já começou retorna `409`; antes do início, passa a `CANCELLED` e libera o intervalo. Repetir o cancelamento retorna a reserva já cancelada sem alterar o momento original de cancelamento.

## Migrações e ambientes

A migração `prisma/migrations/20261223000200_create_reservations/migration.sql` adiciona a tabela de reservas e a restrição de exclusão. O schema Prisma descreve os modelos, mas não representa a restrição `EXCLUDE`; esse trecho de SQL é parte necessária do esquema do banco.

A migração de autenticação acrescenta usuários, papéis e a associação opcional de dono às reservas existentes. Ela preserva os registros, os nomes de solicitantes já armazenados e a proteção de horários. Novas reservas criadas pela API sempre recebem o dono autenticado.

Use `npm run db:migrate`, que executa `prisma migrate deploy`, para aplicar as migrações versionadas. Ao criar migrações futuras, preserve a extensão e a restrição de exclusão e revise o SQL gerado. Não substitua as migrações por `prisma db push` nem resete o banco para atualizar esta etapa.

A API local usa `127.0.0.1:3003`. O PostgreSQL de desenvolvimento usa `55432`; os testes HTTP usam um PostgreSQL descartável em `55433`, com as mesmas migrações. As portas dos bancos também ficam limitadas a `127.0.0.1`.

O comando `setup:local` cria o `.env` quando necessário e completa somente valores ausentes ou vazios para o segredo JWT e o administrador de demonstração. Valores aleatórios são gravados somente nesse arquivo ignorado pelo Git, sem aparecer na saída do comando. O `db:seed` cria recursos e, quando configurada, a conta administrativa; ele preserva dados existentes. Trocar `JWT_SECRET` invalida tokens anteriores, enquanto alterar uma senha no `.env` e repetir o seed não modifica a senha de uma conta já criada.

Os testes de concorrência precisam executar contra PostgreSQL real para verificar a restrição do banco, além das regras testadas isoladamente. Os comandos e o roteiro de demonstração estão no [README](../README.md).

## Limites desta etapa

Não há edição do horário de uma reserva: cancele a existente e crie outra. Também não há exclusão do histórico, criação de reservas para terceiros, gerenciamento de contas, recuperação de senha, refresh token ou revogação individual de tokens. O acesso expira após 15 minutos e exige novo login. A aplicação permanece uma demonstração local; configuração para publicação e operação em múltiplas instâncias fica para uma próxima etapa.
