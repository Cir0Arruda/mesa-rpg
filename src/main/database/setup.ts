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
  for (const comando of comandos) await conexao.query(comando);
  await conexao.end();
  console.log(`${comandos.length} tabelas verificadas/criadas.`);
}

principal().catch((erro: Error) => {
  console.error("Falha ao criar as tabelas:", erro.message);
  process.exitCode = 1;
});
