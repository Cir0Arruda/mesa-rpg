// Cria as tabelas no banco configurado no .env (use no laboratório, sem Docker).
import { readFileSync } from "node:fs";
import mysql from "mysql2/promise";
import { Banco } from "./Banco";

async function principal(): Promise<void> {
  process.loadEnvFile(".env");
  const conexao = await mysql.createConnection(Banco.configDoAmbiente(process.env));
  const comandos = readFileSync("database/schema.sql", "utf8")
    .replace(/^--.*$/gm, "")
    .split(";")
    .map((c) => c.trim())
    .filter(Boolean);
  try {
    for (const comando of comandos) await conexao.query(comando);
    const [colunas] = await conexao.query<mysql.RowDataPacket[]>(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS " +
        "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'jogadores' AND COLUMN_NAME = 'ntfy_topico'",
    );
    if (!colunas.length) {
      await conexao.query("ALTER TABLE jogadores ADD COLUMN ntfy_topico VARCHAR(40) AFTER telegram_chat_id");
    }
    console.log(`${comandos.length} tabelas verificadas/criadas.`);
  } finally {
    await conexao.end();
  }
}

principal().catch((erro: Error) => {
  console.error("Falha ao criar as tabelas:", erro.message);
  process.exitCode = 1;
});
