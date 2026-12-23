# Fluxo de trabalho

- Trabalhar em etapas pequenas e parar para o usuário revisar antes de ampliar o escopo.
- A etapa atual finaliza a demonstração local para portfólio, com execução em Docker, integração contínua e documentação fiel ao código. O projeto não terá hospedagem ou deploy.
- Preservar autenticação, permissões e vínculo das reservas ao usuário autenticado. Preservar reservas antigas sem inventar proprietários.
- O projeto é somente backend. A interface Swagger serve para documentar e testar a API.
- Executar commits e pushes somente quando o usuário pedir explicitamente.
- Quando autorizados, seguir a sequência: um commit, seu push, próximo commit, seu push. Confirmar cada push antes de criar outro commit.
- Separar alterações independentes em commits pequenos, com mensagens descritivas.
- Trabalhar somente neste repositório e preservar servidores e dados dos outros projetos.
- A prévia local usa a porta 3003, o PostgreSQL de desenvolvimento usa 55432 e o banco descartável de testes usa 55433, todos publicados somente em 127.0.0.1. A API dentro do container pode escutar em 0.0.0.0 somente com CONTAINERIZED=true.
- Não executar a API pelo Node.js e pelo Compose simultaneamente na porta 3003. Ao alternar os modos, parar somente a API correspondente e preservar o banco, seu volume e os dados.
- A integração contínua verifica tipos, testes e build; não adicionar etapas de hospedagem, deploy ou publicação de imagens.
- A apresentação de portfólio deve refletir a stack e as funcionalidades implementadas. Usar capturas reais, sem senhas, tokens ou arquivos de ambiente visíveis.
- Não adicionar segredos ao Git. Arquivos temporários e logs ficam em `.preview/`.
