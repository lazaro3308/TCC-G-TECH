# Segurança e implantação gratuita — G-TECH

Este guia descreve a arquitetura planejada para uma demonstração acadêmica hospedada gratuitamente. A publicação ainda depende da criação dos serviços, configuração do banco e testes pós-publicação. Não existe URL pública confirmada.

## Arquitetura

| Componente | Serviço | Configuração |
|---|---|---|
| Front-end React/Vite | Render Static Site (Free) | Diretório `client`, build `npm ci && npm run build`, saída `dist`. |
| API Node.js/Express | Render Web Service (Free) | Diretório `server`, build `npm ci`, start `npm start`, health check `/health`. |
| Banco relacional | TiDB Cloud Starter | Instância compatível com MySQL e TLS. |

O site e a API ficam em subdomínios `onrender.com`. São origens diferentes, mas do mesmo site para a política SameSite. O cookie permanece `HttpOnly`, `Secure` em produção e `SameSite=Lax`; CORS deve permitir apenas a URL HTTPS exata do front-end. Se mudar de domínio/provedor, reavaliar cookies, CORS e CSRF.

## Limitações do gratuito

- Render Static Sites são gratuitos e não suspendem por inatividade.
- Render Free Web Services podem suspender após 15 minutos sem tráfego e demorar aproximadamente um minuto para iniciar novamente.
- O sistema de arquivos do serviço web gratuito é efêmero; não armazenar uploads nem dados persistentes no disco local.
- TiDB Cloud Starter tem cotas gratuitas sujeitas a limites de armazenamento e consumo. Confirmar cotas, região, requisitos de rede/TLS e recursos de backup no painel antes da publicação.
- Esta configuração é adequada para demonstração acadêmica, não oferece SLA nem disponibilidade comercial garantida.

## Deploy pelo Render Blueprint

O arquivo `render.yaml` na raiz prepara os dois serviços web. Após conectar o GitHub ao Render:

1. Criar um Blueprint e selecionar este repositório e a branch `main` depois que este PR for revisado e integrado.
2. Conferir `gtech-api` (Web Service) e `gtech-web` (Static Site).
3. Preencher `CLIENT_ORIGIN` com a URL HTTPS exata gerada para `gtech-web`.
4. Configurar `DB_HOST`, `DB_PORT`, `DB_USER` e `DB_PASSWORD` com as credenciais do TiDB.
5. Confirmar `DB_SSL=true`, `NODE_ENV=production` e o `JWT_SECRET` gerado pelo Render.
6. O Blueprint define `VITE_API_URL` com a URL pública da API.
7. Validar `https://<api>/health`, login e criação de chamados.

## Banco TiDB Cloud Starter

1. Criar uma instância Starter no modo MySQL-compatible.
2. Criar o banco `g_tech_suporte` e um usuário exclusivo para a aplicação.
3. Copiar host, porta, usuário e senha para as variáveis secretas do serviço `gtech-api`.
4. Manter `DB_SSL=true`; a API configura TLS com validação do certificado.
5. Aplicar `server/database/schema.sql` e apenas as migrações ainda não executadas, em ordem. Não reaplicar schema em banco com dados existentes.
6. Conceder ao usuário da aplicação apenas os privilégios necessários. Não usar root.
7. Testar conexão e operações antes de divulgar o endereço.

## Variáveis de ambiente

| Variável | Configuração |
|---|---|
| `NODE_ENV` | `production` |
| `JWT_SECRET` | Gerado pelo Render; nunca versionar |
| `CLIENT_ORIGIN` | URL HTTPS exata do Render Static Site |
| `DB_HOST`, `DB_PORT` | Dados do TiDB |
| `DB_USER`, `DB_PASSWORD` | Usuário exclusivo e senha secreta |
| `DB_NAME` | `g_tech_suporte` |
| `DB_SSL` | `true` |
| `VITE_API_URL` | URL HTTPS pública da API |

Render fornece `PORT` automaticamente. Variáveis `VITE_*` são incorporadas ao JavaScript público; nunca colocar segredos nelas.

## Segurança e riscos conhecidos

- Senhas são armazenadas com bcrypt; as rotas revisadas usam consultas parametrizadas.
- A API usa Helmet, limite de corpo JSON, rate limiting e validação da origem.
- JWT expira em 8 horas e o estado da conta é revalidado no banco em cada requisição autenticada.
- Cookie de sessão `HttpOnly`, `Secure` em produção e `SameSite=Lax` para os subdomínios Render.
- Cadastro técnico está habilitado e cria conta ativa imediatamente. Antes de divulgação pública, considerar convite ou aprovação de técnicos.
- Tokens móveis são JWT stateless; não há revogação individual imediata.
- Criar administrador com `npm run create:admin --prefix server` em ambiente controlado. Nunca usar endpoint público para criar credenciais administrativas.
- Não versionar `.env`, senhas, tokens, chaves ou dados pessoais.
- Revisão estática não equivale a pentest ou auditoria independente.

## Checklist pós-publicação

- [ ] API responde em `/health`.
- [ ] Site carrega por HTTPS e usa `VITE_API_URL` correto.
- [ ] Login, logout e cadastro de cliente funcionam.
- [ ] Cliente abre chamado e acompanha atualizações feitas pelo técnico.
- [ ] Cliente A não acessa chamados do cliente B.
- [ ] Cliente não acessa rotas técnicas/administrativas; técnico não acessa rotas administrativas.
- [ ] Conta desativada perde acesso.
- [ ] Cookies e CORS funcionam somente para a origem esperada.
- [ ] Backup/restauração foram avaliados conforme os recursos do banco.
- [ ] Responsividade e navegação foram verificadas no endereço publicado.

## Testes automatizados e limites

- `npm run build --prefix client`
- `npm test --prefix server`
- `npm run test:integration --prefix server` (requer banco de teste MySQL-compatible).
- O Playwright atual verifica a tela de autenticação em 320, 360, 390, 430, 768, 1024 e 1440 px; não certifica todas as páginas.

CI aprovado não significa que os serviços foram publicados. A hospedagem gratuita destina-se à demonstração acadêmica, sem garantia de disponibilidade comercial.