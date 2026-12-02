# Segurança e implantação — G-TECH

Este documento registra a revisão estática do repositório e o procedimento de preparação para produção. Uma revisão de código não substitui teste de invasão, validação do provedor ou auditoria independente.

## Controles encontrados no código

- Senhas armazenadas com hash bcrypt (custo 12); cadastro exige senha de 12 a 128 caracteres.
- Consultas MySQL parametrizadas nos fluxos revisados.
- Sessão web em cookie HTTP-only, SameSite=Lax e Secure habilitado automaticamente em NODE_ENV=production.
- JWT com expiração de 8 horas, issuer e audience verificados; conta e perfil são revalidados no banco a cada requisição autenticada.
- Helmet, limite de JSON de 20 KB, rate limit global e limite específico para autenticação.
- CORS com origem exata configurada em produção e cabeçalhos/métodos explicitamente limitados.
- Autorização por perfil para áreas administrativa e técnica; operações de chamados verificam o perfil.
- Testes automatizados existentes para validação, autenticação móvel e integração com MySQL.

## Pontos que precisam ser resolvidos antes de produção

1. Criar usuário MySQL exclusivo para a aplicação, sem privilégios administrativos; não usar root.
2. Definir JWT_SECRET aleatório, privado e com pelo menos 32 caracteres. Nunca versionar .env, tokens ou senhas.
3. Configurar NODE_ENV=production, CLIENT_ORIGIN com a URL HTTPS exata do front-end e HTTPS no domínio da API.
4. Confirmar que o provedor protege variáveis secretas, restringe acesso ao banco e oferece backups testáveis.
5. Cadastro técnico é público e cria conta ativa imediatamente, conforme regra funcional atual. Se a aplicação for aberta ao público, considerar convite/aprovação ou verificação adicional antes de liberar esse perfil.
6. Tokens móveis são JWT stateless com validade de 8 horas. Desativar uma conta impede novas requisições autenticadas após a revalidação no banco, mas não existe revogação individual imediata de token; avaliar lista de revogação/rotação se isso for requisito.
7. Configurar política de backup e retenção, monitoramento de erros, atualização de dependências e procedimento de resposta a incidentes.
8. Executar testes manuais de autorização com contas separadas: cliente A não acessa chamados do cliente B; cliente não acessa rotas técnicas/admin; técnico não acessa rotas administrativas; conta desativada perde acesso.

## Variáveis de ambiente

Copie server/.env.example para um arquivo .env apenas no ambiente de execução. Em produção, use o painel de secrets do provedor, não um arquivo commitado.

| Variável | Configuração de produção |
|---|---|
| NODE_ENV | production |
| PORT | Porta fornecida pelo host |
| DB_HOST, DB_PORT, DB_NAME | Dados do banco de produção |
| DB_USER, DB_PASSWORD | Usuário exclusivo da aplicação |
| JWT_SECRET | Segredo aleatório privado, mínimo 32 caracteres |
| CLIENT_ORIGIN | URL HTTPS exata do front-end |

## Preparação de implantação

1. Criar banco MySQL de produção e importar server/database/schema.sql.
2. Aplicar migrações em ordem, uma única vez, registrando quais já foram executadas.
3. Criar usuário SQL de menor privilégio e configurar secrets no host da API.
4. Publicar a API a partir de server/ com npm ci --omit=dev e comando npm start.
5. Publicar o front-end a partir de client/: npm ci, npm run build; servir client/dist em host estático com HTTPS e fallback SPA para index.html.
6. Definir a URL pública da API na configuração de build do cliente e confirmar o contrato de client/src/services/api.js antes de compilar.
7. Criar o primeiro administrador usando npm run create:admin --prefix server em ambiente seguro; não criar credenciais administrativas por endpoint público.
8. Validar /health, login/logout, cadastro, abertura e atualização de chamado, histórico, CORS, cookies HTTPS e isolamento entre contas.
9. Fazer backup inicial e testar restauração antes de liberar o sistema.

## Verificações automatizadas

- npm run build --prefix client
- npm test --prefix server
- npm run test:integration --prefix server (requer MySQL de teste)
- Teste Playwright de ausência de overflow horizontal em 320, 360, 390, 430, 768, 1024 e 1440 px.

A aprovação do CI não comprova a publicação em produção nem substitui os testes manuais com usuários e dados de teste.