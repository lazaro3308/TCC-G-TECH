// Carrega as variáveis de ambiente definidas no arquivo .env para process.env
require("dotenv").config();

// Bibliotecas principais para servidor HTTP, segurança, autenticação, cookies e banco MySQL
const express = require("express");
const path = require("node:path");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const mysql = require("mysql2/promise");
const crypto = require("node:crypto");

// Funções auxiliares de validação de dados/origem e extração de token mobile
const { isValidEmail, validateTicketPayload, isAllowedClientOrigin } = require("./utils/validation");
const { getRequestToken, isMobileClient } = require("./utils/mobile-auth");

const app = express();

// Porta da API e segredo JWT extraídos do ambiente (com fallback seguro apenas para porta)
const PORT = +(process.env.PORT || 3000);
const secret = process.env.JWT_SECRET;
const production = process.env.NODE_ENV === "production";
const origin = process.env.CLIENT_ORIGIN || "http://localhost:5173";

// Importância: impede o servidor de subir sem um segredo JWT forte, evitando tokens fáceis de forjar
if (!secret || secret.length < 32) {
  console.error("Configure JWT_SECRET com pelo menos 32 caracteres.");
  process.exit(1);
}

// Pool de conexões MySQL: reutiliza conexões abertas em vez de abrir/fechar uma por requisição
const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: +(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "g_tech_suporte",
  waitForConnections: true,
  connectionLimit: 10,
  charset: "utf8mb4",
  ssl: process.env.DB_TLS === "true" ? { minVersion: "TLSv1.2" } : undefined,
});

// Configurações padrão do cookie HTTP-only de sessão (reduz risco de roubo via XSS)
const cookie = {
  httpOnly: true,
  secure: production || process.env.COOKIE_SECURE === "true",
  sameSite: "lax",
  path: "/",
  maxAge: 8 * 60 * 60 * 1000,
};

// Listas permitidas de status e prioridades para validar entradas e filtros
const statuses = [
  "Aguardando atendimento",
  "Em atendimento",
  "Aguardando cliente",
  "Resolvido",
  "Cancelado",
];
const priorities = ["Baixa", "Normal", "Alta", "Urgente"];

// Oculta o cabeçalho "X-Powered-By: Express" para não expor a tecnologia do servidor
app.disable("x-powered-by");

// Helmet adiciona cabeçalhos HTTP de segurança (proteção contra clickjacking, MIME sniffing etc.)
app.use(helmet());

// CORS controla quais origens (front-end) podem acessar a API, quais métodos (incluindo DELETE) e credenciais
app.use(cors({
  origin: (requestOrigin, callback) => {
    if (isAllowedClientOrigin(requestOrigin, origin, production)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Client-Type"],
}));

// Limita o tamanho do JSON recebido a 20 KB para mitigar ataques de payload gigante (DoS)
app.use(express.json({ limit: "10mb" }));

// Lê cookies enviados nas requisições (necessário para acessar o cookie gtech_session)
app.use(cookieParser());

// Limite rigoroso para rotas de autenticação (8 tentativas a cada 15 min) contra força bruta
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
});

// Limite geral da API (120 requisições por minuto por IP) para estabilidade e proteção contra abuso
app.use(rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
}));

// Bloqueia requisições de escrita (POST, PATCH, PUT, DELETE) vindas de origens não permitidas
app.use((req, res, next) => {
  if (
    ["POST", "PATCH", "PUT", "DELETE"].includes(req.method) &&
    req.path !== "/health" &&
    !isAllowedClientOrigin(req.get("origin"), origin, production)
  ) {
    return res.status(403).json({ mensagem: "Origem não autorizada." });
  }
  next();
});

const emailOK = isValidEmail;

// FUNÇÃO: issueSession
// Gera um token JWT assinado com expiração de 8h e, para navegadores, grava em cookie HTTP-only
function issueSession(res, user, { setCookie = true } = {}) {
  const token = jwt.sign(
    { sub: String(user.id), perfil: user.perfil },
    secret,
    { expiresIn: "8h", issuer: "gtech-api", audience: "gtech-client" },
  );
  if (setCookie) res.cookie("gtech_session", token, cookie);
  return token;
}

// MIDDLEWARE: auth
// Valida o token JWT e confere no MySQL se o usuário existe, está ativo e mantém o mesmo perfil
async function auth(req, res, next) {
  let payload;
  const token = getRequestToken(req);
  if (!token) {
    return res.status(401).json({ mensagem: "Faça login novamente." });
  }
  try {
    payload = jwt.verify(token, secret, {
      issuer: "gtech-api",
      audience: "gtech-client",
    });
  } catch {
    return res.status(401).json({ mensagem: "Faça login novamente." });
  }

  try {
    const [rows] = await db.execute(
      "SELECT id,perfil,ativo FROM usuarios WHERE id=? LIMIT 1",
      [Number(payload.sub)],
    );
    const current = rows[0];
    // Revalidar no banco garante que uma conta desativada ou alterada seja bloqueada na hora
    if (!current || !current.ativo || current.perfil !== payload.perfil) {
      return res.status(401).json({ mensagem: "Conta indisponível. Faça login novamente." });
    }
    req.user = { id: Number(current.id), perfil: current.perfil };
    return next();
  } catch (error) {
    console.error("Validação de sessão:", error.code);
    return res.status(503).json({ mensagem: "Não foi possível validar sua sessão no momento." });
  }
}

// MIDDLEWARE: technician
// Restringe a rota apenas a usuários com perfil "tecnico"
const technician = (req, res, next) =>
  req.user.perfil === "tecnico"
    ? next()
    : res.status(403).json({ mensagem: "Acesso exclusivo da equipe técnica." });

// MIDDLEWARE: administrator
// Restringe a rota apenas a usuários com perfil "admin"
const administrator = (req, res, next) =>
  req.user.perfil === "admin"
    ? next()
    : res.status(403).json({ mensagem: "Acesso exclusivo da administração." });

// FUNÇÃO: ticketLookup
// Padroniza a busca de chamados aceitando tanto ID numérico quanto código textual (ex.: GT-2026-XXXX)
function ticketLookup(id) {
  const value = String(id || "");
  if (/^\d+$/.test(value)) return { sql: "c.id = ?", value: Number(value) };
  return { sql: "c.codigo = ?", value };
}

// ROTA: GET /health
// Endpoint simples para monitorar se o servidor HTTP está respondendo
app.get("/health", (_req, res) => res.json({ status: "ok" }));

// ROTA: POST /auth/register
// Cadastra novo cliente com senha criptografada (bcrypt) e inicia a sessão
app.post("/auth/register", authLimit, async (req, res) => {
  const { nome, email, senha, empresa, telefone } = req.body || {};
  if (
    typeof nome !== "string" || nome.trim().length < 2 || nome.length > 120 ||
    !emailOK(email) ||
    typeof senha !== "string" || senha.length < 12 || senha.length > 128
  ) {
    return res.status(400).json({
      mensagem: "Informe nome, e-mail válido e senha entre 12 e 128 caracteres.",
    });
  }

  try {
    const [result] = await db.execute(
      "INSERT INTO usuarios(nome,email,senha_hash,empresa,telefone,perfil) VALUES(?,?,?,?,?,'cliente')",
      [
        nome.trim(),
        email.trim().toLowerCase(),
        await bcrypt.hash(senha, 12),
        typeof empresa === "string" ? empresa.trim().slice(0, 160) : null,
        typeof telefone === "string" ? telefone.trim().slice(0, 30) : null,
      ],
    );
    const user = {
      id: result.insertId,
      nome: nome.trim(),
      email: email.trim().toLowerCase(),
      perfil: "cliente",
      empresa: empresa || "",
    };
    const mobileClient = isMobileClient(req);
    const token = issueSession(res, user, { setCookie: !mobileClient });
    const response = { usuario: user };
    if (mobileClient) response.token = token;
    return res.status(201).json(response);
  } catch (error) {
    return res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      mensagem: error.code === "ER_DUP_ENTRY"
        ? "E-mail já cadastrado."
        : "Falha ao cadastrar cliente.",
    });
  }
});

// ROTA: POST /auth/register-technician
// Cria conta de técnico já ativa com hash seguro de senha
app.post("/auth/register-technician", authLimit, async (req, res) => {
  if (production && process.env.ALLOW_PUBLIC_TECHNICIAN_SIGNUP !== "true") {
    return res.status(403).json({ mensagem: "Cadastro técnico público está desativado." });
  }

  const { nome, email, senha, telefone } = req.body || {};
  if (
    typeof nome !== "string" || nome.trim().length < 2 || nome.length > 120 ||
    !emailOK(email) ||
    typeof senha !== "string" || senha.length < 12 || senha.length > 128 ||
    (telefone != null && (typeof telefone !== "string" || telefone.length > 30))
  ) {
    return res.status(400).json({ mensagem: "Informe nome, e-mail válido e senha entre 12 e 128 caracteres." });
  }

  const normalizedEmail = email.trim().toLowerCase();
  try {
    const [result] = await db.execute(
      "INSERT INTO usuarios(nome,email,senha_hash,telefone,perfil,ativo) VALUES(?,?,?,?, 'tecnico', 1)",
      [nome.trim(), normalizedEmail, await bcrypt.hash(senha, 12), telefone?.trim() || null],
    );
    const user = { id: result.insertId, nome: nome.trim(), email: normalizedEmail, perfil: "tecnico", empresa: "" };
    const mobileClient = isMobileClient(req);
    const token = issueSession(res, user, { setCookie: !mobileClient });
    const response = { mensagem: "Cadastro técnico concluído. Sua conta já está ativa.", usuario: user };
    if (mobileClient) response.token = token;
    return res.status(201).json(response);
  } catch (error) {
    console.error("Cadastro técnico:", error.code);
    return res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      mensagem: error.code === "ER_DUP_ENTRY" ? "Este e-mail já possui uma conta." : "Não foi possível concluir o cadastro técnico.",
    });
  }
});

// ROTA: POST /auth/login
// Autentica e-mail, senha e perfil do usuário e emite a sessão JWT
app.post("/auth/login", authLimit, async (req, res) => {
  const { email, senha, perfil } = req.body || {};
  if (!emailOK(email) || typeof senha !== "string" || !["cliente", "tecnico", "admin"].includes(perfil)) {
    return res.status(400).json({ mensagem: "Dados inválidos." });
  }

  try {
    const [rows] = await db.execute(
      "SELECT id,nome,email,senha_hash,perfil,empresa,telefone,avatar_url,ativo FROM usuarios WHERE email=? LIMIT 1",
      [email.trim().toLowerCase()],
    );
    const user = rows[0];
    const passwordMatches = user ? await bcrypt.compare(senha, user.senha_hash) : false;
    if (!user || !passwordMatches || !user.ativo || user.perfil !== perfil) {
      return res.status(401).json({ mensagem: "E-mail, senha ou perfil incorretos." });
    }
    const mobileClient = isMobileClient(req);
    const token = issueSession(res, user, { setCookie: !mobileClient });
    const response = {
      usuario: {
        id: user.id,
        nome: user.nome,
        email: user.email,
        perfil: user.perfil,
        empresa: user.empresa || "",
        telefone: user.telefone || "",
        avatar_url: user.avatar_url || null,
      },
    };
    if (mobileClient) response.token = token;
    return res.json(response);
  } catch (error) {
    // Registra a mensagem SQL no terminal para facilitar o diagnóstico sem expor detalhes ao usuário.
    console.error("Login:", error.code, error.sqlMessage || error.message);
    return res.status(500).json({ mensagem: "Falha na autenticação." });
  }
});

// ROTA: POST /auth/logout
// Limpa o cookie de sessão para encerrar o acesso no navegador
app.post("/auth/logout", (_req, res) => {
  res.clearCookie("gtech_session", { ...cookie, maxAge: undefined });
  return res.status(204).end();
});

// ROTA: GET /auth/me
// Retorna os dados atualizados do usuário autenticado na sessão
app.get("/auth/me", auth, async (req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT id,nome,email,perfil,empresa,telefone,avatar_url FROM usuarios WHERE id=? AND ativo=1",
      [req.user.id],
    );
    if (!rows[0]) return res.status(401).json({ mensagem: "Conta indisponível." });
    return res.json({ usuario: rows[0] });
  } catch (error) {
    console.error("Sessão:", error.code);
    return res.status(500).json({ mensagem: "Falha ao consultar a sessão." });
  }
});

// ROTA: PATCH /auth/profile
// Atualiza somente os dados editáveis da própria conta autenticada.
app.patch("/auth/profile", auth, async (req, res) => {
  const { nome, telefone, empresa, avatar_url: avatar } = req.body || {};
  if (typeof nome !== "string" || nome.trim().length < 2 || nome.trim().length > 120 ||
      (telefone != null && (typeof telefone !== "string" || telefone.length > 30)) ||
      (empresa != null && (typeof empresa !== "string" || empresa.length > 160))) {
    return res.status(400).json({ mensagem: "Confira nome, telefone e empresa." });
  }
  if (avatar != null && (typeof avatar !== "string" ||
      avatar.length > 1400000 ||
      !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(avatar))) {
    return res.status(400).json({ mensagem: "A foto deve ser JPG, PNG ou WEBP e ter no máximo 1 MB." });
  }
  try {
    await db.execute(
      "UPDATE usuarios SET nome=?,telefone=?,empresa=CASE WHEN perfil='cliente' THEN ? ELSE empresa END,avatar_url=? WHERE id=? AND ativo=1",
      [nome.trim(), telefone?.trim() || null, empresa?.trim() || null, avatar || null, req.user.id],
    );
    const [rows] = await db.execute(
      "SELECT id,nome,email,perfil,empresa,telefone,avatar_url FROM usuarios WHERE id=? AND ativo=1",
      [req.user.id],
    );
    if (!rows[0]) return res.status(404).json({ mensagem: "Conta não encontrada." });
    return res.json({ usuario: rows[0] });
  } catch (error) {
    console.error("Atualização de perfil:", error.code);
    return res.status(500).json({ mensagem: "Não foi possível atualizar o perfil. Verifique se a migração do banco foi aplicada." });
  }
});

// ROTA: GET /admin/solicitacoes
// Lista solicitações de cadastro técnico filtradas por status (apenas admin)
app.get("/admin/solicitacoes", auth, administrator, async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : "pendente";
  if (!["pendente", "aprovada", "recusada", "todas"].includes(status)) {
    return res.status(400).json({ mensagem: "Filtro de solicitações inválido." });
  }
  try {
    const [rows] = await db.execute(
      `SELECT s.id,s.nome,s.email,s.telefone,s.status,s.criado_em,s.analisado_em,
              s.motivo_recusa,u.nome AS administrador_nome
       FROM solicitacoes_tecnicos s
       LEFT JOIN usuarios u ON u.id=s.analisado_por
       ${status === "todas" ? "" : "WHERE s.status=?"}
       ORDER BY FIELD(s.status,'pendente','aprovada','recusada'),s.criado_em DESC`,
      status === "todas" ? [] : [status],
    );
    return res.json({ solicitacoes: rows });
  } catch (error) {
    console.error("Solicitações administrativas:", error.code);
    return res.status(500).json({ mensagem: "Falha ao consultar solicitações." });
  }
});

// ROTA: PATCH /admin/solicitacoes/:id
// Aprova ou recusa uma solicitação de técnico usando transação para manter consistência
app.patch("/admin/solicitacoes/:id", auth, administrator, async (req, res) => {
  const id = Number(req.params.id);
  const { decisao, motivo } = req.body || {};
  if (!Number.isSafeInteger(id) || id < 1 || !["aprovar", "recusar"].includes(decisao) ||
      (motivo != null && (typeof motivo !== "string" || motivo.length > 500))) {
    return res.status(400).json({ mensagem: "Decisão ou identificação inválida." });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [requests] = await connection.execute(
      "SELECT * FROM solicitacoes_tecnicos WHERE id=? FOR UPDATE", [id],
    );
    const request = requests[0];
    if (!request || request.status !== "pendente") {
      await connection.rollback();
      return res.status(404).json({ mensagem: "Solicitação pendente não encontrada." });
    }

    if (decisao === "aprovar") {
      const [existing] = await connection.execute(
        "SELECT id FROM usuarios WHERE email=? LIMIT 1", [request.email],
      );
      if (existing.length) {
        await connection.rollback();
        return res.status(409).json({ mensagem: "Este e-mail já está cadastrado. A solicitação não foi aprovada." });
      }
      await connection.execute(
        "INSERT INTO usuarios(nome,email,senha_hash,telefone,perfil,ativo) VALUES(?,?,?,?,'tecnico',1)",
        [request.nome, request.email, request.senha_hash, request.telefone],
      );
      await connection.execute(
        "UPDATE solicitacoes_tecnicos SET status='aprovada',analisado_por=?,analisado_em=CURRENT_TIMESTAMP,motivo_recusa=NULL WHERE id=?",
        [req.user.id, id],
      );
    } else {
      await connection.execute(
        "UPDATE solicitacoes_tecnicos SET status='recusada',analisado_por=?,analisado_em=CURRENT_TIMESTAMP,motivo_recusa=? WHERE id=?",
        [req.user.id, motivo?.trim() || null, id],
      );
    }
    await connection.commit();
    return res.json({ mensagem: decisao === "aprovar" ? "Técnico aprovado e liberado para acesso." : "Solicitação recusada." });
  } catch (error) {
    await connection.rollback();
    console.error("Decisão administrativa:", error.code);
    return res.status(500).json({ mensagem: "Não foi possível processar a solicitação." });
  } finally {
    connection.release();
  }
});

// ROTA: GET /admin/tecnicos
// Lista técnicos cadastrados para gerenciamento administrativo
app.get("/admin/tecnicos", auth, administrator, async (_req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT id,nome,email,telefone,ativo,criado_em FROM usuarios WHERE perfil='tecnico' ORDER BY nome ASC",
    );
    return res.json({ tecnicos: rows });
  } catch (error) {
    console.error("Lista administrativa de técnicos:", error.code);
    return res.status(500).json({ mensagem: "Falha ao consultar técnicos." });
  }
});

// ROTA: PATCH /admin/tecnicos/:id
// Ativa ou desativa o acesso de um técnico
app.patch("/admin/tecnicos/:id", auth, administrator, async (req, res) => {
  const id = Number(req.params.id);
  const { ativo } = req.body || {};
  if (!Number.isSafeInteger(id) || id < 1 || typeof ativo !== "boolean") {
    return res.status(400).json({ mensagem: "Identificação ou estado inválido." });
  }
  try {
    const [result] = await db.execute(
      "UPDATE usuarios SET ativo=? WHERE id=? AND perfil='tecnico'",
      [ativo ? 1 : 0, id],
    );
    if (!result.affectedRows) return res.status(404).json({ mensagem: "Técnico não encontrado." });
    return res.json({ mensagem: ativo ? "Acesso do técnico reativado." : "Acesso do técnico desativado." });
  } catch (error) {
    console.error("Estado do técnico:", error.code);
    return res.status(500).json({ mensagem: "Não foi possível alterar o acesso do técnico." });
  }
});

// ROTA: POST /chamados
// Cria um chamado e registra o evento inicial no histórico dentro de uma transação atômica
app.post("/chamados", auth, async (req, res) => {
  if (req.user.perfil !== "cliente") {
    return res.status(403).json({ mensagem: "Somente clientes podem abrir chamados." });
  }

  const ticketValidationError = validateTicketPayload(req.body);
  if (ticketValidationError) return res.status(400).json({ mensagem: ticketValidationError });
  const { titulo, categoria, prioridade, descricao } = req.body;
  const attachments = req.body.anexos === undefined ? [] : req.body.anexos;
  if (!Array.isArray(attachments) || attachments.length > 3) return res.status(400).json({ mensagem: "Anexe no máximo 3 arquivos por chamado." });
  const allowedAttachmentTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  const parsedAttachments = [];
  for (const file of attachments) {
    if (!file || typeof file.nome !== "string" || file.nome.trim().length < 1 || file.nome.length > 180 || !allowedAttachmentTypes.includes(file.tipo) || typeof file.dados !== "string") return res.status(400).json({ mensagem: "Um dos anexos possui dados ou formato inválido." });
    const match = file.dados.match(/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match || match[1] !== file.tipo) return res.status(400).json({ mensagem: "Conteúdo de anexo inválido." });
    const buffer = Buffer.from(match[2], "base64");
    if (!buffer.length || buffer.length > 2 * 1024 * 1024 || buffer.toString("base64") !== match[2]) return res.status(400).json({ mensagem: "Cada anexo deve ter no máximo 2 MB." });
    const validSignature = file.tipo === "image/jpeg" ? buffer.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff]))
      : file.tipo === "image/png" ? buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      : file.tipo === "image/webp" ? buffer.subarray(0,4).toString() === "RIFF" && buffer.subarray(8,12).toString() === "WEBP"
      : buffer.subarray(0,5).toString() === "%PDF-";
    if (!validSignature) return res.status(400).json({ mensagem: "O conteúdo de um arquivo não corresponde ao formato informado." });
    parsedAttachments.push({ nome: file.nome.trim(), tipo: file.tipo, tamanho: buffer.length, dados: buffer });
  }

  const codigo = "GT-" + new Date().getFullYear() + "-" +
    crypto.randomBytes(4).toString("hex").toUpperCase();
  let connection;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [result] = await connection.execute(
      "INSERT INTO chamados(codigo,cliente_id,titulo,categoria,prioridade,descricao) VALUES(?,?,?,?,?,?)",
      [codigo, req.user.id, titulo.trim(), categoria.trim(), prioridade, descricao.trim()],
    );
    await connection.execute(
      "INSERT INTO historico_chamados(chamado_id,autor_id,mensagem) VALUES(?,?,?)",
      [result.insertId, req.user.id, "Chamado aberto pelo cliente."],
    );
    for (const file of parsedAttachments) {
      await connection.execute("INSERT INTO anexos_chamados(chamado_id,autor_id,nome,tipo,tamanho,dados) VALUES(?,?,?,?,?,?)",
        [result.insertId, req.user.id, file.nome, file.tipo, file.tamanho, file.dados]);
    }
    await connection.commit();
    transactionStarted = false;
    return res.status(201).json({
      chamado: {
        id: result.insertId,
        codigo,
        titulo: titulo.trim(),
        categoria: categoria.trim(),
        prioridade,
        status: "Aguardando atendimento",
        descricao: descricao.trim(),
      },
    });
  } catch (error) {
    if (connection && transactionStarted) await connection.rollback();
    console.error("Chamado:", error.code || error.message);
    const message = error.code === "ER_NO_SUCH_TABLE"
      ? "Estrutura do banco incompleta: verifique as tabelas chamados e historico_chamados."
      : error.code === "ER_NO_REFERENCED_ROW_2"
        ? "O cliente da sessão não foi encontrado no banco. Entre novamente."
        : error.code === "ER_BAD_FIELD_ERROR"
          ? "A estrutura da tabela chamados está desatualizada. É necessária uma migração."
          : "Não foi possível registrar o chamado. Verifique a conexão com o banco e tente novamente.";
    return res.status(500).json({ mensagem: message });
  } finally {
    if (connection) connection.release();
  }
});

// ROTA: DELETE /chamados/:id/historico
// Apaga os registros do histórico apenas quando o chamado estiver "Resolvido" ou "Cancelado"
app.delete("/chamados/:id/historico", auth, technician, async (req, res) => {
  const lookup = ticketLookup(req.params.id);
  let connection;
  let transactionStarted = false;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [rows] = await connection.execute(
      `SELECT c.id, c.codigo, c.status
       FROM chamados c
       WHERE ${lookup.sql}
       LIMIT 1
       FOR UPDATE`,
      [lookup.value],
    );

    const ticket = rows[0];

    if (!ticket) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ mensagem: "Chamado não encontrado." });
    }

    if (!["Resolvido", "Cancelado"].includes(ticket.status)) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({
        mensagem: "Só é possível apagar o histórico de chamados resolvidos ou cancelados.",
      });
    }

    const [deleted] = await connection.execute(
      "DELETE FROM historico_chamados WHERE chamado_id = ?",
      [ticket.id],
    );

    await connection.commit();
    transactionStarted = false;

    return res.status(200).json({
      mensagem: `Histórico do chamado ${ticket.status.toLowerCase()} apagado com sucesso.`,
      chamadoId: ticket.id,
      codigo: ticket.codigo,
      removidos: deleted.affectedRows || 0,
    });
  } catch (error) {
    if (connection && transactionStarted) {
      await connection.rollback();
    }
    console.error("Apagar histórico:", error.code, error.sqlMessage || error.message);
    return res.status(500).json({ mensagem: "Não foi possível apagar o histórico." });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});


 // ROTA: DELETE /chamados/:id
 // Exclui definitivamente o chamado e seu histórico
 
app.delete("/chamados/:id", auth, async (req, res) => {
  // Permite exclusão somente para técnicos e administradores
  if (!["tecnico", "admin"].includes(req.user.perfil)) {
    return res.status(403).json({
      mensagem: "Você não tem permissão para excluir chamados."
    });
  }

  const lookup = ticketLookup(req.params.id);

  let connection;
  let transactionStarted = false;

  try {
    connection = await db.getConnection();

    await connection.beginTransaction();
    transactionStarted = true;

    // Localiza o chamado pelo ID ou código
    const [rows] = await connection.execute(
      `SELECT c.id, c.codigo
       FROM chamados AS c
       WHERE ${lookup.sql}
       LIMIT 1
       FOR UPDATE`,
      [lookup.value]
    );

    const ticket = rows[0];

    if (!ticket) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(404).json({
        mensagem: "Chamado não encontrado."
      });
    }

    // Exclui primeiro o histórico relacionado
    await connection.execute(
      `DELETE FROM historico_chamados
       WHERE chamado_id = ?`,
      [ticket.id]
    );

    // Exclui o chamado da tabela principal
    const [result] = await connection.execute(
      `DELETE FROM chamados
       WHERE id = ?`,
      [ticket.id]
    );

    if (result.affectedRows === 0) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(404).json({
        mensagem: "Não foi possível excluir o chamado."
      });
    }

    // Confirma a exclusão no banco
    await connection.commit();
    transactionStarted = false;

    return res.status(200).json({
      mensagem: "Chamado excluído com sucesso.",
      id: ticket.id,
      codigo: ticket.codigo
    });

  } catch (error) {
    if (connection && transactionStarted) {
      await connection.rollback();
      transactionStarted = false;
    }

    console.error(
      "Exclusão de chamado:",
      error.code,
      error.sqlMessage || error.message
    );

    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        mensagem: "Existem outros registros relacionados a este chamado. É necessário verificar essas relações antes da exclusão."
      });
    }

    return res.status(500).json({
      mensagem: "Não foi possível excluir o chamado."
    });

  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// CHAT DO CHAMADO
// Cliente acessa somente os próprios chamados; técnicos acessam a fila técnica.
async function findChatTicket(id, user) {
  const lookup = ticketLookup(id);
  const [rows] = await db.execute(
    `SELECT c.id,c.codigo,c.cliente_id FROM chamados c WHERE ${lookup.sql} LIMIT 1`,
    [lookup.value],
  );
  const ticket = rows[0];
  if (!ticket) return null;
  if (user.perfil === "cliente" && Number(ticket.cliente_id) !== Number(user.id)) return null;
  if (user.perfil !== "cliente" && user.perfil !== "tecnico") return null;
  return ticket;
}

app.get("/chamados/:id/anexos", auth, async (req, res) => {
  try {
    const ticket = await findChatTicket(req.params.id, req.user);
    if (!ticket) return res.status(404).json({ mensagem: "Chamado não encontrado." });
    const [rows] = await db.execute("SELECT id,nome,tipo,tamanho,dados,criado_em FROM anexos_chamados WHERE chamado_id=? ORDER BY id ASC", [ticket.id]);
    return res.json({ anexos: rows.map(file => ({ id:file.id, nome:file.nome, tipo:file.tipo, tamanho:Number(file.tamanho), dados:`data:${file.tipo};base64,${Buffer.from(file.dados).toString("base64")}`, criado_em:file.criado_em })) });
  } catch (error) {
    console.error("Anexos - listar:", error.code, error.sqlMessage || error.message);
    return res.status(500).json({ mensagem: "Não foi possível carregar os anexos." });
  }
});

app.get("/chamados/:id/mensagens", auth, async (req, res) => {
  try {
    const ticket = await findChatTicket(req.params.id, req.user);
    if (!ticket) return res.status(404).json({ mensagem: "Chamado não encontrado." });
    const [rows] = await db.execute(
      `SELECT m.id,m.mensagem,m.imagem_data,m.imagem_tipo,m.criado_em,
              u.id autor_id,u.nome autor_nome,u.perfil autor_perfil
       FROM mensagens_chamados m
       JOIN usuarios u ON u.id=m.autor_id
       WHERE m.chamado_id=?
       ORDER BY m.criado_em ASC,m.id ASC
       LIMIT 300`,
      [ticket.id],
    );
    return res.json({ mensagens: rows });
  } catch (error) {
    console.error("Chat - listar:", error.code, error.sqlMessage || error.message);
    return res.status(500).json({ mensagem: "Não foi possível carregar a conversa." });
  }
});

app.post("/chamados/:id/mensagens", auth, async (req, res) => {
  const { mensagem, imagem_data: image, imagem_tipo: imageType } = req.body || {};
  const cleanMessage = typeof mensagem === "string" ? mensagem.trim() : "";
  if (cleanMessage.length > 2000 ||
      (image != null && (typeof image !== "string" || image.length > 1400000 ||
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(image))) ||
      (imageType != null && !["image/jpeg","image/png","image/webp"].includes(imageType)) ||
      (!cleanMessage && !image) ||
      (image && !imageType)) {
    return res.status(400).json({ mensagem: "Envie uma mensagem de até 2.000 caracteres e uma imagem JPG, PNG ou WEBP de até 1 MB." });
  }
  try {
    const ticket = await findChatTicket(req.params.id, req.user);
    if (!ticket) return res.status(404).json({ mensagem: "Chamado não encontrado." });
    const [result] = await db.execute(
      "INSERT INTO mensagens_chamados(chamado_id,autor_id,mensagem,imagem_data,imagem_tipo) VALUES(?,?,?,?,?)",
      [ticket.id, req.user.id, cleanMessage || null, image || null, imageType || null],
    );
    const [rows] = await db.execute(
      `SELECT m.id,m.mensagem,m.imagem_data,m.imagem_tipo,m.criado_em,
              u.id autor_id,u.nome autor_nome,u.perfil autor_perfil
       FROM mensagens_chamados m JOIN usuarios u ON u.id=m.autor_id WHERE m.id=?`,
      [result.insertId],
    );
    return res.status(201).json({ mensagem: rows[0] });
  } catch (error) {
    console.error("Chat - enviar:", error.code, error.sqlMessage || error.message);
    return res.status(500).json({ mensagem: "Não foi possível enviar a mensagem." });
  }
});

// CONVERSA DIRETA CLIENTE ↔ EQUIPE TÉCNICA (independente dos chamados)
function validTeamMessagePayload(body) {
  const cleanMessage = typeof body?.mensagem === "string" ? body.mensagem.trim() : "";
  const image = body?.imagem_data ?? null;
  const imageType = body?.imagem_tipo ?? null;
  if (cleanMessage.length > 2000 ||
      (image != null && (typeof image !== "string" || image.length > 1400000 ||
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(image))) ||
      (imageType != null && !["image/jpeg", "image/png", "image/webp"].includes(imageType)) ||
      (!cleanMessage && !image) || (image && !imageType)) return null;
  return { cleanMessage, image, imageType };
}

app.get("/conversas", auth, async (req, res) => {
  try {
    if (req.user.perfil === "cliente") return res.json({ conversas: [], cliente_id: req.user.id });
    if (req.user.perfil !== "tecnico") return res.status(403).json({ mensagem: "Acesso exclusivo da equipe técnica." });
    const [rows] = await db.execute(
      `SELECT u.id cliente_id,u.nome cliente_nome,u.email cliente_email,
        (SELECT m.mensagem FROM mensagens_equipe m WHERE m.cliente_id=u.id ORDER BY m.criado_em DESC,m.id DESC LIMIT 1) ultima_mensagem,
        (SELECT m.imagem_data IS NOT NULL FROM mensagens_equipe m WHERE m.cliente_id=u.id ORDER BY m.criado_em DESC,m.id DESC LIMIT 1) ultima_tem_imagem,
        (SELECT m.criado_em FROM mensagens_equipe m WHERE m.cliente_id=u.id ORDER BY m.criado_em DESC,m.id DESC LIMIT 1) ultima_data
       FROM usuarios u WHERE u.perfil='cliente' AND EXISTS (SELECT 1 FROM mensagens_equipe m WHERE m.cliente_id=u.id)
       ORDER BY ultima_data DESC LIMIT 200`,
    );
    return res.json({ conversas: rows });
  } catch (error) {
    console.error("Conversa equipe - listar:", error.code, error.sqlMessage || error.message);
    return res.status(500).json({ mensagem: "Não foi possível carregar as conversas." });
  }
});

app.get("/conversas/:clienteId/mensagens", auth, async (req, res) => {
  const clientId = Number(req.params.clienteId);
  if (!Number.isSafeInteger(clientId) || clientId <= 0 ||
      (req.user.perfil === "cliente" && clientId !== req.user.id) ||
      !["cliente", "tecnico"].includes(req.user.perfil)) return res.status(403).json({ mensagem: "Você não tem acesso a esta conversa." });
  try {
    const [clients] = await db.execute("SELECT id FROM usuarios WHERE id=? AND perfil='cliente' AND ativo=1 LIMIT 1", [clientId]);
    if (!clients.length) return res.status(404).json({ mensagem: "Cliente não encontrado." });
    const [rows] = await db.execute(
      `SELECT m.id,m.cliente_id,m.mensagem,m.imagem_data,m.imagem_tipo,m.criado_em,
        u.id autor_id,u.nome autor_nome,u.perfil autor_perfil
       FROM mensagens_equipe m JOIN usuarios u ON u.id=m.autor_id
       WHERE m.cliente_id=? ORDER BY m.criado_em ASC,m.id ASC LIMIT 300`, [clientId]);
    return res.json({ mensagens: rows });
  } catch (error) {
    console.error("Conversa equipe - mensagens:", error.code, error.sqlMessage || error.message);
    return res.status(500).json({ mensagem: "Não foi possível carregar as mensagens." });
  }
});

app.post("/conversas/:clienteId/mensagens", auth, async (req, res) => {
  const clientId = Number(req.params.clienteId);
  const payload = validTeamMessagePayload(req.body || {});
  if (!Number.isSafeInteger(clientId) || clientId <= 0 ||
      (req.user.perfil === "cliente" && clientId !== req.user.id) ||
      !["cliente", "tecnico"].includes(req.user.perfil)) return res.status(403).json({ mensagem: "Você não tem acesso a esta conversa." });
  if (!payload) return res.status(400).json({ mensagem: "Envie uma mensagem de até 2.000 caracteres e uma imagem JPG, PNG ou WEBP de até 1 MB." });
  try {
    const [clients] = await db.execute("SELECT id FROM usuarios WHERE id=? AND perfil='cliente' AND ativo=1 LIMIT 1", [clientId]);
    if (!clients.length) return res.status(404).json({ mensagem: "Cliente não encontrado." });
    const [result] = await db.execute(
      "INSERT INTO mensagens_equipe(cliente_id,autor_id,mensagem,imagem_data,imagem_tipo) VALUES(?,?,?,?,?)",
      [clientId, req.user.id, payload.cleanMessage || null, payload.image, payload.imageType]);
    const [rows] = await db.execute(
      `SELECT m.id,m.cliente_id,m.mensagem,m.imagem_data,m.imagem_tipo,m.criado_em,
        u.id autor_id,u.nome autor_nome,u.perfil autor_perfil
       FROM mensagens_equipe m JOIN usuarios u ON u.id=m.autor_id WHERE m.id=?`, [result.insertId]);
    return res.status(201).json({ mensagem: rows[0] });
  } catch (error) {
    console.error("Conversa equipe - enviar:", error.code, error.sqlMessage || error.message);
    return res.status(500).json({ mensagem: "Não foi possível enviar a mensagem." });
  }
});

// ROTA: GET /chamados
// Lista chamados: técnicos veem todos com filtros; clientes veem apenas os próprios chamados
app.get("/chamados", auth, async (req, res) => {
  try {
    if (req.user.perfil === "tecnico") {
      const { status, prioridade, tecnico_id: technicianId } = req.query;
      if (status && !statuses.includes(status)) {
        return res.status(400).json({ mensagem: "Filtro de status inválido." });
      }
      if (prioridade && !priorities.includes(prioridade)) {
        return res.status(400).json({ mensagem: "Filtro de prioridade inválido." });
      }
      if (technicianId && technicianId !== "sem_responsavel" &&
          (!/^\d+$/.test(String(technicianId)) || Number(technicianId) < 1)) {
        return res.status(400).json({ mensagem: "Filtro de responsável inválido." });
      }

      const conditions = [];
      const values = [];
      if (status) { conditions.push("c.status=?"); values.push(status); }
      if (prioridade) { conditions.push("c.prioridade=?"); values.push(prioridade); }
      if (technicianId === "sem_responsavel") {
        conditions.push("c.tecnico_id IS NULL");
      } else if (technicianId) {
        conditions.push("c.tecnico_id=?");
        values.push(Number(technicianId));
      }
      const where = conditions.length ? "WHERE " + conditions.join(" AND ") : "";
      const [rows] = await db.execute(
        `SELECT c.*,u.nome cliente_nome,u.email cliente_email,t.nome tecnico_nome
         FROM chamados c
         JOIN usuarios u ON u.id=c.cliente_id
         LEFT JOIN usuarios t ON t.id=c.tecnico_id
         ${where}
         ORDER BY FIELD(c.prioridade,'Urgente','Alta','Normal','Baixa'), c.criado_em DESC
         LIMIT 250`,
        values,
      );
      return res.json({ chamados: rows });
    }

    const [rows] = await db.execute(
      "SELECT c.*,t.nome tecnico_nome FROM chamados c LEFT JOIN usuarios t ON t.id=c.tecnico_id WHERE c.cliente_id=? ORDER BY c.criado_em DESC LIMIT 250",
      [req.user.id],
    );
    return res.json({ chamados: rows });
  } catch (error) {
    console.error("Lista:", error.code);
    return res.status(500).json({ mensagem: "Falha ao listar chamados." });
  }
});

// ROTA: GET /chamados/:id/historico
// Consulta a linha do tempo de atualizações do chamado respeitando a posse do cliente
app.get("/chamados/:id/historico", auth, async (req, res) => {
  const lookup = ticketLookup(req.params.id);
  try {
    const [ticketRows] = await db.execute(
      `SELECT c.id,c.cliente_id FROM chamados c WHERE ${lookup.sql} LIMIT 1`,
      [lookup.value],
    );
    const ticket = ticketRows[0];
    if (!ticket) return res.status(404).json({ mensagem: "Chamado não encontrado." });
    if (req.user.perfil === "cliente" && Number(ticket.cliente_id) !== Number(req.user.id)) {
      return res.status(404).json({ mensagem: "Chamado não encontrado." });
    }
    const [history] = await db.execute(
      `SELECT h.id,h.status_anterior,h.status_novo,h.mensagem,h.criado_em,
              u.nome autor_nome,u.perfil autor_perfil
       FROM historico_chamados h
       JOIN usuarios u ON u.id=h.autor_id
       WHERE h.chamado_id=?
       ORDER BY h.criado_em ASC,h.id ASC`,
      [ticket.id],
    );
    return res.json({ historico: history });
  } catch (error) {
    console.error("Histórico:", error.code);
    return res.status(500).json({ mensagem: "Falha ao consultar o histórico." });
  }
});

// ROTA: GET /tecnico/responsaveis
// Lista técnicos ativos para atribuição de chamados (apenas técnico)
app.get("/tecnico/responsaveis", auth, technician, async (_req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT id,nome,email FROM usuarios WHERE perfil='tecnico' AND ativo=1 ORDER BY nome ASC",
    );
    return res.json({ tecnicos: rows });
  } catch (error) {
    console.error("Responsáveis:", error.code);
    return res.status(500).json({ mensagem: "Falha ao listar técnicos." });
  }
});

// ROTA: PATCH /chamados/:id
// Atualiza status, técnico responsável ou resposta técnica e registra alterações no histórico
app.patch("/chamados/:id", auth, technician, async (req, res) => {
  const lookup = ticketLookup(req.params.id);
  const body = req.body || {};
  const hasStatus = Object.prototype.hasOwnProperty.call(body, "status");
  const hasReply = Object.prototype.hasOwnProperty.call(body, "resposta");
  const hasTechnician = Object.prototype.hasOwnProperty.call(body, "tecnico_id");

  if (
    (!hasStatus && !hasReply && !hasTechnician) ||
    (hasStatus && !statuses.includes(body.status)) ||
    (hasReply && (typeof body.resposta !== "string" || body.resposta.length > 3000)) ||
    (hasTechnician && body.tecnico_id !== null &&
      (!Number.isSafeInteger(Number(body.tecnico_id)) || Number(body.tecnico_id) < 1))
  ) {
    return res.status(400).json({ mensagem: "Atualização inválida." });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [ticketRows] = await connection.execute(
      `SELECT c.id,c.status,c.tecnico_id,c.resposta_tecnica FROM chamados c WHERE ${lookup.sql} FOR UPDATE`,
      [lookup.value],
    );
    const current = ticketRows[0];
    if (!current) {
      await connection.rollback();
      return res.status(404).json({ mensagem: "Chamado não encontrado." });
    }

    if (["Resolvido", "Cancelado"].includes(current.status)) {
      await connection.rollback();
      return res.status(409).json({
        mensagem: "Chamados resolvidos ou cancelados não podem mais ser modificados.",
      });
    }

    const currentTechnicianId = current.tecnico_id === null ? null : Number(current.tecnico_id);
    let nextTechnicianId = currentTechnicianId;
    let nextTechnicianName = null;
    if (hasTechnician) {
      nextTechnicianId = body.tecnico_id === null ? null : Number(body.tecnico_id);
      if (nextTechnicianId !== null) {
        const [technicians] = await connection.execute(
          "SELECT id,nome FROM usuarios WHERE id=? AND perfil='tecnico' AND ativo=1 LIMIT 1",
          [nextTechnicianId],
        );
        if (!technicians[0]) {
          await connection.rollback();
          return res.status(400).json({ mensagem: "O responsável selecionado não é um técnico ativo." });
        }
        nextTechnicianName = technicians[0].nome;
      }
    }

    const nextStatus = hasStatus ? body.status : current.status;
    const nextReply = hasReply ? body.resposta.trim() : current.resposta_tecnica;
    await connection.execute(
      "UPDATE chamados SET status=?,tecnico_id=?,resposta_tecnica=? WHERE id=?",
      [nextStatus, nextTechnicianId, nextReply || null, current.id],
    );

    if (hasStatus && nextStatus !== current.status) {
      await connection.execute(
        "INSERT INTO historico_chamados(chamado_id,autor_id,status_anterior,status_novo,mensagem) VALUES(?,?,?,?,?)",
        [current.id, req.user.id, current.status, nextStatus, `Status alterado de "${current.status}" para "${nextStatus}".`],
      );
    }
    if (hasTechnician && nextTechnicianId !== currentTechnicianId) {
      const message = nextTechnicianId === null
        ? "Responsável técnico removido do chamado."
        : `Chamado atribuído ao técnico ${nextTechnicianName}.`;
      await connection.execute(
        "INSERT INTO historico_chamados(chamado_id,autor_id,mensagem) VALUES(?,?,?)",
        [current.id, req.user.id, message],
      );
    }
    if (hasReply && body.resposta.trim() && body.resposta.trim() !== (current.resposta_tecnica || "")) {
      await connection.execute(
        "INSERT INTO historico_chamados(chamado_id,autor_id,mensagem) VALUES(?,?,?)",
        [current.id, req.user.id, "Resposta técnica registrada: " + body.resposta.trim()],
      );
    }

    await connection.commit();
    return res.json({ mensagem: "Chamado atualizado com sucesso." });
  } catch (error) {
    await connection.rollback();
    console.error("Atualização:", error.code);
    return res.status(500).json({ mensagem: "Falha ao atualizar chamado." });
  } finally {
    connection.release();
  }
});

// ROTA: GET /tecnico/resumo
// Retorna contadores agregados de chamados para o painel técnico
app.get("/tecnico/resumo", auth, technician, async (_req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT COUNT(*) total,SUM(status='Aguardando atendimento') aguardando,SUM(status='Em atendimento') andamento,SUM(status='Resolvido') resolvidos FROM chamados",
    );
    return res.json({ resumo: rows[0] });
  } catch (error) {
    console.error("Resumo:", error.code);
    return res.status(500).json({ mensagem: "Falha ao consultar indicadores." });
  }
});

// MIDDLEWARE GLOBAL DE ERROS
// Captura erros não tratados nas rotas e devolve resposta JSON padronizada sem vazar detalhes internos
app.use((error, _req, res, _next) => {
  console.error("API:", error.message);
  return res.status(500).json({ mensagem: "Erro interno do servidor." });
});

// INICIALIZAÇÃO DO SERVIDOR
// Garante a coluna usada pelo perfil antes de disponibilizar as rotas de autenticação.
async function ensureChatSchema(connection) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS mensagens_chamados (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      chamado_id BIGINT UNSIGNED NOT NULL,
      autor_id BIGINT UNSIGNED NOT NULL,
      mensagem VARCHAR(2000) NULL,
      imagem_data MEDIUMTEXT NULL,
      imagem_tipo VARCHAR(40) NULL,
      criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_mensagens_chamado FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE CASCADE,
      CONSTRAINT fk_mensagens_autor FOREIGN KEY (autor_id) REFERENCES usuarios(id),
      INDEX idx_mensagens_chamado_data (chamado_id, criado_em, id)
    ) ENGINE=InnoDB
  `);
}


async function ensureTeamChatSchema(connection) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS mensagens_equipe (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      cliente_id BIGINT UNSIGNED NOT NULL,
      autor_id BIGINT UNSIGNED NOT NULL,
      mensagem VARCHAR(2000) NULL,
      imagem_data MEDIUMTEXT NULL,
      imagem_tipo VARCHAR(40) NULL,
      criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_mensagens_equipe_cliente FOREIGN KEY (cliente_id) REFERENCES usuarios(id),
      CONSTRAINT fk_mensagens_equipe_autor FOREIGN KEY (autor_id) REFERENCES usuarios(id),
      INDEX idx_mensagens_equipe_cliente_data (cliente_id, criado_em, id)
    ) ENGINE=InnoDB
  `);
}

async function ensureTicketAttachmentsSchema(connection) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS anexos_chamados (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      chamado_id BIGINT UNSIGNED NOT NULL,
      autor_id BIGINT UNSIGNED NOT NULL,
      nome VARCHAR(180) NOT NULL,
      tipo VARCHAR(80) NOT NULL,
      tamanho INT UNSIGNED NOT NULL,
      dados MEDIUMBLOB NOT NULL,
      criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_anexos_chamado FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE CASCADE,
      CONSTRAINT fk_anexos_autor FOREIGN KEY (autor_id) REFERENCES usuarios(id),
      INDEX idx_anexos_chamado (chamado_id, id)
    ) ENGINE=InnoDB
  `);
}

async function ensureProfileSchema(connection) {
  const [columns] = await connection.execute(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios' AND COLUMN_NAME = 'avatar_url'",
  );

  if (columns.length === 0) {
    await connection.query(
      "ALTER TABLE usuarios ADD COLUMN avatar_url MEDIUMTEXT NULL AFTER telefone",
    );
    console.log("Banco atualizado: coluna usuarios.avatar_url criada.");
  }
}

// Testa a conexão e aplica apenas a migração aditiva ausente antes de abrir a API.
app.use(express.static(path.join(__dirname, "../client/dist")));
app.get("/{*path}", (req, res, next) => {
  if (!(req.get("accept") || "").includes("text/html")) {
    return res.status(404).json({ mensagem: "Rota não encontrada." });
  }
  res.sendFile(path.join(__dirname, "../client/dist/index.html"), (error) => {
    if (error) next(error);
  });
});

db.getConnection()
  .then(async (connection) => {
    try {
      await ensureProfileSchema(connection);
      await ensureChatSchema(connection);
      await ensureTeamChatSchema(connection);
      await ensureTicketAttachmentsSchema(connection);
    } finally {
      connection.release();
    }
    app.listen(PORT, () => console.log("G-TECH API ativa na porta " + PORT));
  })
  .catch((error) => {
    console.error("Inicialização do MySQL:", error.code, error.sqlMessage || error.message);
    process.exit(1);
  });
