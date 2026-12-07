const fs = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2/promise");

const required = ["DB_HOST", "DB_USER", "DB_PASSWORD"];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error("Variáveis de banco ausentes:", missing.join(", "));
  process.exit(1);
}

if (process.env.DB_NAME && process.env.DB_NAME !== "g_tech_suporte") {
  console.error("O arquivo schema.sql cria o banco g_tech_suporte. Ajuste DB_NAME para esse valor.");
  process.exit(1);
}

async function main() {
  const schemaPath = path.join(__dirname, "../database/schema.sql");
  const schema = fs.readFileSync(schemaPath, "utf8");
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 4000),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true,
    ssl: process.env.DB_TLS === "true" ? { minVersion: "TLSv1.2" } : undefined,
  });

  try {
    await connection.query(schema);
    console.log("Esquema do G-TECH criado ou já atualizado.");
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Não foi possível preparar o banco:", error.code || error.message);
  process.exit(1);
});
