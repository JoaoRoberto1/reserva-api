# Reserva API no portfólio

Projeto de backend para demonstração local. O código é a entrega principal; Swagger, resultados de testes e documentação ajudam a apresentar suas decisões técnicas. Não há frontend, hospedagem ou deploy.

## Apresentação em português

**Reserva API — reservas de salas e equipamentos**

API REST desenvolvida com NestJS, TypeScript e PostgreSQL para consultar disponibilidade e gerenciar reservas. Possui autenticação JWT, permissões de usuário e administrador e cancelamento com histórico. A proteção contra horários sobrepostos é aplicada também no banco, inclusive em solicitações simultâneas.

**Destaques:** controle de acesso por dono da reserva, transações e restrição de exclusão no PostgreSQL, validação de intervalos com fuso horário, documentação Swagger e testes de integração com banco real.

## English presentation

**Reserva API — room and equipment booking**

A REST API built with NestJS, TypeScript and PostgreSQL to check availability and manage bookings. It includes JWT authentication, user and administrator permissions, and cancellation with booking history. Overlapping bookings are also prevented at the database level, including concurrent requests.

**Highlights:** ownership-based access control, PostgreSQL transactions and exclusion constraints, timezone-aware interval validation, Swagger documentation, and integration tests against a real database.

## Stack implementada

| Área | Tecnologias e implementação |
| --- | --- |
| Aplicação | Node.js, NestJS 12, TypeScript 5.9 |
| Persistência | PostgreSQL 17, Prisma 7, migrações SQL |
| Identidade | JWT, Argon2id, papéis `USER` e `ADMIN` |
| Concorrência | Transações, bloqueios de linha, restrição `EXCLUDE USING gist` com `btree_gist` |
| Contratos | Swagger/OpenAPI, validação de DTOs |
| Testes | Node.js Test Runner, Nest Testing, Supertest, PostgreSQL real |
| Execução local | Docker e Docker Compose; API também executável pelo Node.js |
| Integração contínua | Workflow do GitHub Actions para tipos, testes, build da API e imagens Docker; sem deploy |

O workflow configura as verificações remotas, cujos resultados ficam na aba Actions do repositório. Os resultados abaixo foram obtidos localmente.

## Evidências verificadas

Na versão 0.3.0, passaram 38 testes unitários e 50 cenários de integração com PostgreSQL real, além da checagem de tipos e do build local. O Node também contabiliza os três agrupadores de integração, exibindo 53 no total E2E. A revisão pelo navegador confirmou login administrativo, autorização no Swagger, consulta da identidade e leitura dos recursos de demonstração.

As imagens Docker foram compiladas com Node.js 24.24.0. API e PostgreSQL ficaram saudáveis e as migrações não apresentaram pendências. O comando `docker:seed` preservou um administrador, três recursos e nenhuma reserva no banco local. O ciclo `docker:down` → `docker:up` também foi validado: o banco permaneceu ativo durante a parada, a API voltou saudável e os registros foram preservados. Novas capturas devem usar os resultados da execução que estiver sendo apresentada.

## Capturas disponíveis

<img src="images/swagger-overview.webp" alt="Swagger da Reserva API 0.3.0 em execução local, com as operações recolhidas." width="560">

| Captura real | O que mostra |
| --- | --- |
| [Visão geral do Swagger](images/swagger-overview.webp) | Versão 0.3.0 e grupos de endpoints da aplicação local. |
| [Consulta de recursos](images/swagger-resources-response.webp) | Resposta `200` de `GET /api/v1/resources`, filtrando a sala de demonstração `SALA-01`. |
| [Consulta de disponibilidade](images/swagger-availability-response.webp) | Resposta `200` de `GET /api/v1/resources/{id}/availability`, com intervalo futuro disponível. |

As imagens de resposta registram consultas `GET`; não representam criação, conflito ou cancelamento de reservas. Essas regras são verificadas pelos testes de integração. As capturas não exibem credenciais ou tokens.

## Roteiro para reproduzir as capturas

1. **Visão geral da API.** Abra `http://127.0.0.1:3003/docs`, mantenha as operações recolhidas e mostre os grupos Autenticação, Recursos, Disponibilidade e Reservas. A versão deve ficar visível.
2. **Consulta de recursos.** Autentique uma conta de demonstração e autorize o Swagger. Execute `GET /api/v1/resources` com `q=SALA-01`. Capture a área da resposta `200` e o JSON retornado.
3. **Disponibilidade.** Use o ID da sala retornada, escolha um intervalo futuro e execute `GET /api/v1/resources/{id}/availability`. Capture a resposta real, incluindo `available` e `reason`, sem criar ou cancelar reservas.
4. **Evidência adicional de testes.** Execute os comandos de verificação do README e capture o resumo real no terminal, incluindo o nome do comando. Não há imagem de testes nesta galeria. Se apresentar o GitHub Actions, use uma rodada que realmente tenha concluído e indique seu resultado.

Utilize recursos e contas destinados à demonstração e escolha datas futuras no dia da captura. O roteiro de consultas preserva as reservas existentes.

Antes de salvar uma captura, recolha o login e feche o modal **Authorize**. O Swagger pode mostrar o token no comando cURL e nos cabeçalhos de requisição, mesmo em operações de leitura: capture apenas a resposta ou recolha a operação inteira. Não inclua senhas, tokens, `.env`, hashes de senha ou credenciais de conexão na imagem. Revise o arquivo final antes de adicioná-lo ao portfólio.

O texto e o roteiro não substituem capturas: use imagens da aplicação executada e resultados observados, sem reconstruir telas ou números de testes.
