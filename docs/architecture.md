# Arquitetura da Reserva API

A versão 0.2.0 reúne cadastro de recursos e reservas em uma aplicação NestJS com PostgreSQL. O Swagger documenta e executa os endpoints; não há frontend, autenticação ou permissões nesta etapa. `requesterName` é um campo informado na requisição, não uma identidade verificada.

```mermaid
flowchart LR
    Client[Swagger ou cliente HTTP] --> Controller[Controllers e DTOs]
    Controller --> Service[Serviços de recursos e reservas]
    Service --> Prisma[Prisma e transações]
    Prisma --> Database[(PostgreSQL)]
    Database --- Constraint[Restrição de exclusão de horários]
```

Os controllers definem as rotas e o contrato OpenAPI. Os DTOs validam os campos, filtros e formatos. Os serviços aplicam as regras de negócio e coordenam o acesso ao banco. A validação da aplicação fornece respostas úteis ao cliente; a integridade das reservas também é protegida no PostgreSQL.

## Modelo e intervalos

Um recurso representa uma sala ou um equipamento. Cada reserva pertence a um recurso e contém título, solicitante, início, fim e status `CONFIRMED` ou `CANCELLED`. O cancelamento registra `cancelledAt` e mantém o registro no histórico. Inativar um recurso bloqueia novas reservas, preservando as anteriores.

As datas são recebidas com fuso explícito e armazenadas como instantes em `timestamptz`. A criação exige início futuro e fim posterior ao início. Os intervalos usam a convenção `[início, fim)`: incluem o instante inicial e excluem o final. Assim, 10h–11h e 11h–12h podem ocupar o mesmo recurso, mas 10h–11h e 10h30–11h30 não podem.

## Por que a checagem de disponibilidade não basta

Duas requisições podem consultar o mesmo intervalo antes de qualquer uma concluir a reserva. Por isso, `GET /resources/{id}/availability` é apenas uma consulta: não bloqueia nem guarda o horário. Uma resposta `AVAILABLE` pode mudar antes do `POST /reservations`.

Na criação, a aplicação abre uma transação, bloqueia a linha do recurso com `SELECT ... FOR NO KEY UPDATE` e verifica novamente seu estado e o intervalo. Esse bloqueio coordena a criação com atualizações do recurso, inclusive a inativação, sem bloquear a leitura da chave estrangeira por outras inserções. Solicitações para recursos diferentes continuam independentes.

A garantia final contra reservas sobrepostas está na restrição `reservations_no_overlap`, criada com `EXCLUDE USING gist` e a extensão `btree_gist`. Ela combina a igualdade do identificador do recurso com a sobreposição do intervalo e considera apenas reservas `CONFIRMED`. Isso também impede conflitos em gravações que não passem pela checagem prévia da aplicação. Um conflito de horário é apresentado ao cliente como `409 Conflict`.

As escolhas de intervalo e bloqueio seguem a documentação do PostgreSQL sobre [restrições em intervalos](https://www.postgresql.org/docs/17/rangetypes.html#RANGETYPES-CONSTRAINT) e [bloqueios de linha](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS).

No cancelamento, a transação bloqueia a linha da reserva. Uma reserva confirmada que já começou retorna `409`; antes do início, passa a `CANCELLED` e libera o intervalo. Repetir o cancelamento retorna a reserva já cancelada sem alterar o momento original de cancelamento.

## Migrações e ambientes

A migração `prisma/migrations/20261223000200_create_reservations/migration.sql` adiciona a tabela de reservas e a restrição de exclusão. O schema Prisma descreve os modelos, mas não representa a restrição `EXCLUDE`; esse trecho de SQL é parte necessária do esquema do banco.

Use `npm run db:migrate`, que executa `prisma migrate deploy`, para aplicar as migrações versionadas. Ao criar migrações futuras, preserve a extensão e a restrição de exclusão e revise o SQL gerado. Não substitua as migrações por `prisma db push` nem resete o banco para atualizar esta etapa.

A API local usa `127.0.0.1:3003`. O PostgreSQL de desenvolvimento usa `55432`; os testes HTTP usam um PostgreSQL descartável em `55433`, com as mesmas migrações. As portas dos bancos também ficam limitadas a `127.0.0.1`.

Os testes de concorrência precisam executar contra PostgreSQL real para verificar a restrição do banco, além das regras testadas isoladamente. Os comandos e o roteiro de demonstração estão no [README](../README.md).

## Limites desta etapa

Não há edição do horário de uma reserva: cancele a existente e crie outra. Também não há exclusão do histórico, autenticação ou associação da reserva a um usuário autenticado. A próxima etapa adicionará identidade e permissões; a aplicação atual permanece uma demonstração local.
