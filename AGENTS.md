# Fluxo de trabalho

- Trabalhar em etapas pequenas e parar para o usuário revisar antes de ampliar o escopo.
- A etapa atual adiciona consulta de disponibilidade, criação, listagem e cancelamento de reservas, com proteção contra sobreposição de horários no PostgreSQL e testes de concorrência. Autenticação e permissões ficam para a próxima etapa.
- O projeto é somente backend. A interface Swagger serve para documentar e testar a API.
- Executar commits e pushes somente quando o usuário pedir explicitamente.
- Quando autorizados, seguir a sequência: um commit, seu push, próximo commit, seu push. Confirmar cada push antes de criar outro commit.
- Separar alterações independentes em commits pequenos, com mensagens descritivas.
- Trabalhar somente neste repositório e preservar servidores e dados dos outros projetos.
- A prévia local usa a porta 3003, o PostgreSQL de desenvolvimento usa 55432 e o banco descartável de testes usa 55433, todos limitados a 127.0.0.1.
- Não adicionar segredos ao Git. Arquivos temporários e logs ficam em `.preview/`.
