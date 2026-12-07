# Publicação de demonstração gratuita

Esta configuração publica a interface e a API no mesmo serviço Render e usa TiDB Cloud Starter como banco MySQL compatível. É indicada para apresentação e testes acadêmicos, não para dados reais de clientes.

## 1. Criar o banco de demonstração

1. Crie uma instância **MySQL-compatible Starter** no TiDB Cloud.
2. Mantenha o limite mensal de gastos em zero para ficar dentro da cota gratuita.
3. Na visão geral da instância, clique em **Connect** e anote host, usuário completo e senha. Não coloque esses valores no GitHub.
4. O deploy prepara o banco automaticamente a partir de `server/database/schema.sql`; não é necessário usar o SQL Editor nem criar um branch.

## 2. Publicar no Render

1. Importe o repositório `lazaro3308/TCC-G-TECH` no Render usando a opção **Blueprint**. O arquivo `render.yaml` configura o build e o serviço.
2. Quando o Render pedir valores, informe `DB_HOST`, `DB_USER` e `DB_PASSWORD` vindos do TiDB. O projeto já configura a porta `4000`, o banco `g_tech_suporte` e TLS.
3. Deixe `ALLOW_PUBLIC_TECHNICIAN_SIGNUP` como `false`. O `JWT_SECRET` é gerado pelo Render.
4. No início de cada deploy, `server/scripts/inicializar-banco.js` executa o esquema com comandos `CREATE ... IF NOT EXISTS`. Depois, o servidor aplica as migrações aditivas existentes.
5. Abra a URL `onrender.com` criada pelo Render e confira `/health` para verificar a API.

## 3. Conta de demonstração

Use apenas nomes, e-mails e chamados fictícios. O cadastro de técnicos fica desativado por padrão em produção porque contas técnicas podem consultar chamados e conversas da equipe. Para criar a primeira conta administrativa, use `server/scripts/criar-admin.js` conectado ao banco de demonstração e nunca compartilhe a senha no repositório ou no chat.

## Limites da modalidade gratuita

O serviço web gratuito do Render pode dormir após 15 minutos sem tráfego e demora cerca de um minuto para voltar. O sistema é apenas uma demonstração: não use dados pessoais ou chamados reais, e não conte com disponibilidade ou backups de produção.
