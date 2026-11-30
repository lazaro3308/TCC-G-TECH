# Integração do aplicativo móvel

O aplicativo React Native/Expo vive em um repositório separado:

- App: https://github.com/lazaro3308/G-TECH-Mobile
- Web/API: https://github.com/lazaro3308/TCC-G-TECH

Os dois clientes usam a mesma API REST e a mesma base MySQL. O aplicativo não deve conectar diretamente ao MySQL.

## Autenticação web

O site continua usando a sessão JWT no cookie `gtech_session`, com as opções HTTP-only, SameSite=Lax e Secure em produção. O front-end web não precisa armazenar nem ler o JWT.

## Autenticação móvel

Nas rotas `POST /auth/login`, `POST /auth/register` e `POST /auth/register-technician`, o app envia:

```http
X-Client-Type: mobile
Content-Type: application/json
```

Quando a autenticação/cadastro é bem-sucedida, a API devolve `token` junto de `usuario`. Para o app, o servidor não cria cookie de sessão; o token é enviado no corpo JSON e deve ser armazenado exclusivamente em armazenamento seguro do sistema operacional (Expo SecureStore).

Nas rotas protegidas, o app envia:

```http
Authorization: Bearer <token>
```

O servidor valida assinatura, emissor, audiência e expiração do JWT e consulta o estado atual do usuário no MySQL antes de autorizar a requisição. Desativar a conta impede a utilização subsequente do token, mesmo antes de sua expiração.

## CORS e requisições nativas

A lista de cabeçalhos permitidos pelo CORS inclui `Authorization` e `X-Client-Type` para o navegador, mas isso não adiciona origens web à lista permitida. A proteção de origem continua usando `CLIENT_ORIGIN` e as regras já existentes.

Aplicativos nativos normalmente não enviam o cabeçalho `Origin`; a API aceita essas chamadas, e os endpoints que exigem sessão continuam exigindo cookie válido ou Bearer válido. O cabeçalho `X-Client-Type` apenas seleciona o formato de resposta da autenticação: ele não concede permissões nem substitui a autenticação.

## Expiração e logout

O JWT móvel expira em 8 horas. O logout do aplicativo remove o token do SecureStore no dispositivo. Como a autenticação atual usa JWT stateless, apagar o token local não revoga uma cópia eventualmente roubada; essa cópia permanece válida até expirar ou até a conta ser desativada. Revogação imediata exigiria uma lista de sessões/tokens no servidor ou uma estratégia de tokens com rotação.

## Configuração de rede

- Emulador Android: use o endereço de host do emulador para alcançar o servidor local (normalmente `http://10.0.2.2:3000`).
- Celular físico: use o IPv4 local da máquina que executa a API, com os dois dispositivos na mesma rede.
- Produção: hospede a API em endereço público com HTTPS.

Nunca exponha a porta do MySQL ao aplicativo nem à internet. O celular deve conversar apenas com a API.
