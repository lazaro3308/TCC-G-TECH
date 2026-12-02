# Segurança e implantação — G-TECH

Este documento descreve a arquitetura de hospedagem gratuita planejada para a demonstração acadêmica. A configuração deve ser validada nos painéis dos provedores no momento da publicação. Plano gratuito não oferece disponibilidade comercial garantida.

## Arquitetura de hospedagem

| Componente | Provedor | Configuração |
|---|---|---|
| Front-end React/Vite | Cloudflare Pages (Free) | Repositório `lazaro3308/TCC-G-TECH`, diretório raiz `client`, comando `npm run build`, saída `dist`, variável `VITE_API_URL` com a URL pública da API. |
| API Node.js/Express | Render (Free Web Service) | Repositório `lazaro3308/TCC-G-TECH`, diretório raiz `server`, build `npm ci`, start `npm start`, health check `/health`. |
| Banco relacional | TiDB Cloud Starter (MySQL-compatible) | Criar instância MySQL-compatible e configurar host, porta, usuário, senha, nome do banco e TLS. |

Os serviços gratuitos são destinados a projetos pessoais, testes e demonstrações. No Render, o serviço gratuito pode entrar em suspensão após 15 minutos sem tráfego e levar aproximadamente um minuto para voltar. Não utilizar esta configuração como serviço crítico ou comercial. O TiDB Starter possui cotas gratuitas sujeitas a limites de uso; quando a cota mensal é atingida, novas conexões podem ser recusadas até a renovação ou alteração do plano.

## Configuração do Cloudflare Pages

1. Criar uma conta e autorizar o acesso ao repositório GitHub.
2. Criar um projeto Pages conectado ao repositório `lazaro3308/TCC-G-TECH`.
3. Definir diretório raiz como `client`.
4. Definir comando de build `npm run build` e diretório de saída `dist`.
5. Cadastrar a variável de build `VITE_API_URL` com a URL HTTPS pública do serviço Render, sem barra final.
6. Usar `main` como branch de produção. Revisar os previews de pull request antes de mesclar alterações.

## Configuração do Render

1. Criar um Web Service conectado ao mesmo repositório e selecionar a branch `main`.
2. Definir Root Directory `server`, Build Command `npm ci` e Start Command `npm start`.
3. Selecionar o plano Free e Health Check Path `/health`.
4. Configurar as variáveis abaixo na área Environment. Não colocar valores secretos no repositório.

| Variável | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `JWT_SECRET` | Segredo aleatório exclusivo com pelo menos 32 caracteres |
| `CLIENT_ORIGIN` | URL HTTPS exata gerada pelo Cloudflare Pages |
| `DB_HOST` | Host fornecido pelo TiDB |
| `DB_PORT` | Porta fornecida pelo TiDB (normalmente 4000) |
| `DB_USER` | Usuário criado no TiDB |
| `DB_PASSWORD` | Senha do usuário do TiDB |
| `DB_NAME` | Nome do banco de dados criado no TiDB |
| `DB_SSL` | `true` |

Render define `PORT` automaticamente. A API usa `process.env.PORT` e inicia após conseguir conectar ao banco.

## Configuração do TiDB Cloud Starter

1. Criar uma instância Starter no modo MySQL-compatible.
2. Criar um banco para o projeto e um usuário dedicado à aplicação.
3. Copiar host, porta, usuário, senha e nome do banco para as variáveis do Render.
4. Habilitar conexão TLS/SSL e configurar `DB_SSL=true` na API.
5. Executar `server/database/schema.sql` e depois aplicar apenas as migrações ainda não executadas, em ordem. Não importar o schema repetidamente sobre dados existentes.
6. Manter credenciais administrativas fora da aplicação e conceder ao usuário da API somente os privilégios necessários ao schema do projeto.

**Atenção:** antes de usar dados reais, confirmar no painel do TiDB as regras de acesso de rede, requisitos de TLS, limites da cota e política de backup/restauração disponíveis no plano atual. Não presumir que o plano gratuito oferece backups automáticos.

## Cookies, CORS e HTTPS

O front-end Cloudflare Pages e a API Render usam domínios diferentes. Em produção, a API configura cookie `HttpOnly`, `Secure` e `SameSite=None` para permitir a sessão web entre origens. O servidor exige a origem configurada nas operações de escrita e CORS aceita apenas `CLIENT_ORIGIN` com credenciais. Não use curingas para a origem. A API e o site devem ser acessados exclusivamente por HTTPS.

## Segurança e limitações conhecidas

- Senhas são armazenadas com bcrypt; as rotas revisadas usam consultas parametrizadas.
- Helmet, limite de corpo JSON, rate limiting e validação de entrada estão habilitados.
- JWT expira em 8 horas e o back-end consulta o estado atual da conta em cada requisição autenticada.
- Cadastro técnico é público e ativa a conta imediatamente. Para uma implantação aberta ao público, restringir o cadastro técnico por convite ou aprovação antes de divulgar o endereço.
- Tokens móveis são JWT stateless; não existe revogação individual imediata. A desativação da conta impede novas requisições após a verificação do estado no banco.
- O sistema ainda precisa de testes manuais de isolamento entre clientes e perfis, verificação de restauração do banco, monitoramento e revisão independente.
- O plano gratuito do Render pode suspender a API por inatividade. A primeira chamada após suspensão pode demorar; isso não deve ser confundido com falha definitiva.
- Não armazenar arquivos enviados no disco local do Render: o sistema de arquivos da instância gratuita é efêmero.

## Checklist de publicação

- [ ] Instância TiDB criada, TLS testado e schema/migrações aplicados.
- [ ] Serviço Render ativo e `/health` retorna `{"status":"ok"}`.
- [ ] `CLIENT_ORIGIN` corresponde exatamente à URL do Pages.
- [ ] `VITE_API_URL` aponta para a API HTTPS correta e o front-end foi reconstruído.
- [ ] Cadastro, login, logout, abertura de chamado, resposta técnica e histórico testados.
- [ ] Cliente A não consegue acessar chamados do cliente B.
- [ ] Cliente não acessa rotas técnicas/administrativas e técnico não acessa rotas administrativas.
- [ ] Conta desativada perde acesso.
- [ ] Administrador inicial criado pelo script em ambiente controlado.
- [ ] Backup e restauração testados conforme recursos do banco contratado.

## Testes automatizados

- `npm run build --prefix client`
- `npm test --prefix server`
- `npm run test:integration --prefix server` (requer banco MySQL compatível de teste)
- Job Playwright no GitHub Actions verifica overflow e largura mínima do formulário de login nas larguras 320, 360, 390, 430, 768, 1024 e 1440 px.

O teste responsivo automatizado atual é um teste de fumaça da tela de autenticação; não certifica todas as páginas nem substitui a verificação manual em dispositivos reais. O CI aprovado também não significa que os serviços externos já foram publicados.