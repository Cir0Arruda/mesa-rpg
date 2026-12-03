import { readFileSync } from "node:fs";
import { isIP } from "node:net";
import mysql, { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";

export type Parametro = string | number | boolean | null;

export interface ConfigBanco {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl?: { rejectUnauthorized: boolean; verifyIdentity: boolean; ca?: string };
  allowPublicKeyRetrieval?: boolean;
}

/** Interface de execução de SQL: os testes podem trocar o banco real por um falso. */
export interface Executor {
  consultar<T>(sql: string, parametros?: Parametro[]): Promise<T[]>;
  executar(sql: string, parametros?: Parametro[]): Promise<{ id: number; afetadas: number }>;
}

class ExecutorMysql implements Executor {
  constructor(protected readonly conexao: Pool | PoolConnection) {}

  // execute() usa prepared statements: o valor viaja separado do SQL (contra SQL Injection).
  async consultar<T>(sql: string, parametros: Parametro[] = []): Promise<T[]> {
    const [linhas] = await this.conexao.execute<RowDataPacket[]>(sql, parametros);
    return linhas as T[];
  }

  async executar(sql: string, parametros: Parametro[] = []) {
    const [r] = await this.conexao.execute<ResultSetHeader>(sql, parametros);
    return { id: r.insertId, afetadas: r.affectedRows };
  }
}

export class Banco extends ExecutorMysql {
  private readonly pool: Pool;

  constructor(config: ConfigBanco) {
    const pool = mysql.createPool({
      ...config,
      connectionLimit: 5,
      connectTimeout: 8000,
      multipleStatements: false,
      dateStrings: true,
      decimalNumbers: true,
      charset: "utf8mb4",
    });
    super(pool);
    this.pool = pool;
    // Servidor remoto pode estar em outro fuso: NOW() passa a valer a hora deste computador.
    const minutos = -new Date().getTimezoneOffset();
    const p = (n: number) => String(Math.trunc(n)).padStart(2, "0");
    const fuso = `${minutos < 0 ? "-" : "+"}${p(Math.abs(minutos) / 60)}:${p(Math.abs(minutos) % 60)}`;
    pool.pool.on("connection", (conexao) => {
      conexao.query("SET time_zone = ?", [fuso], (erro) => {
        if (erro) console.error("Não foi possível ajustar o fuso horário do banco.");
      });
    });
  }

  static configDoAmbiente(env: NodeJS.ProcessEnv): ConfigBanco {
    const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = env;
    if (!DB_HOST || !DB_USER || !DB_PASSWORD || !DB_NAME) {
      throw new Error("Configure o arquivo .env (veja .env.example).");
    }
    // Um valor digitado errado não pode desligar a criptografia sem avisar.
    if (!["", "false", "true", "sem-verificar"].includes(env.DB_SSL ?? "")) {
      throw new Error("DB_SSL deve ser false, true ou sem-verificar.");
    }
    // Com IP não há como conferir o nome do servidor: exige a autoridade certificadora dele.
    if (env.DB_SSL === "true" && isIP(DB_HOST) !== 0 && !env.DB_SSL_CA) {
      throw new Error("DB_SSL=true com endereço IP exige DB_SSL_CA (certificado da autoridade do servidor).");
    }
    return {
      host: DB_HOST,
      port: Number(DB_PORT || 3306),
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      // MySQL 8: buscar a chave pública sem TLS só é aceitável quando o tráfego não sai da máquina.
      allowPublicKeyRetrieval: DB_HOST === "127.0.0.1" || DB_HOST === "localhost",
      // DB_SSL=true criptografa e confere o certificado (DB_SSL_CA aponta para a autoridade).
      // DB_SSL=sem-verificar é um último recurso: alguém na rede poderia se passar pelo servidor.
      ...(env.DB_SSL === "true" || env.DB_SSL === "sem-verificar"
        ? {
            ssl: {
              rejectUnauthorized: env.DB_SSL === "true",
              verifyIdentity: env.DB_SSL === "true" && isIP(DB_HOST) === 0,
              ...(env.DB_SSL_CA ? { ca: readFileSync(env.DB_SSL_CA, "utf8") } : {}),
            },
          }
        : {}),
    };
  }

  /** Tudo ou nada: se um passo falhar, desfaz os anteriores. */
  async transacao<T>(trabalho: (tx: Executor) => Promise<T>): Promise<T> {
    const conexao = await this.pool.getConnection();
    try {
      await conexao.beginTransaction();
      const resultado = await trabalho(new ExecutorMysql(conexao));
      await conexao.commit();
      return resultado;
    } catch (erro) {
      await conexao.rollback();
      throw erro;
    } finally {
      conexao.release();
    }
  }

  fechar(): Promise<void> {
    return this.pool.end();
  }
}
