// Testes sem banco e sem internet.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { TelegramCliente, TradutorCliente, ViaCepCliente } from "../src/main/api/clientes";
import { Banco, Executor, Parametro } from "../src/main/database/Banco";
import { CampanhaRepositorio } from "../src/main/repositories/entidades";
import { Repositorio } from "../src/main/repositories/Repositorio";
import { Senhas } from "../src/main/security/Senhas";
import { ControleTentativas, Sessoes } from "../src/main/security/Sessoes";
import { Validador } from "../src/main/security/Validador";
import type { UsuarioRepositorio } from "../src/main/repositories/UsuarioRepositorio";
import { ServicoAutenticacao } from "../src/main/services/ServicoAutenticacao";
import { ServicoJogo } from "../src/main/services/ServicoJogo";

class ExecutorFalso implements Executor {
  chamadas: { sql: string; parametros: Parametro[] }[] = [];
  async consultar<T>(sql: string, parametros: Parametro[] = []): Promise<T[]> {
    this.chamadas.push({ sql, parametros });
    return [];
  }
  async executar(sql: string, parametros: Parametro[] = []) {
    this.chamadas.push({ sql, parametros });
    return { id: 1, afetadas: 1 };
  }
}

describe("SQL Injection", () => {
  it("o texto digitado vai como parâmetro, nunca dentro do SQL", async () => {
    const db = new ExecutorFalso();
    await new CampanhaRepositorio(db).listar(7, "' OR '1'='1");
    const { sql, parametros } = db.chamadas[0]!;
    assert.ok(!sql.includes("OR '1'='1"));
    assert.equal(parametros[0], 7);
    assert.ok(parametros.includes("%' OR '1'='1%"));
  });

  it("curingas do LIKE são escapados", () => {
    assert.equal(Repositorio.escaparLike("50%_\\"), "50\\%\\_\\\\");
  });
});

describe("XSS", () => {
  const pasta = join(process.cwd(), "src", "renderer");
  const arquivos = (readdirSync(pasta, { recursive: true }) as string[]).filter((a) => a.endsWith(".ts"));

  it("a tela não usa innerHTML, insertAdjacentHTML, eval ou document.write", () => {
    assert.ok(arquivos.length > 0);
    for (const arquivo of arquivos) {
      const codigo = readFileSync(join(pasta, arquivo), "utf8").replace(/\/\/.*$/gm, "");
      const perigosos =
        /\b(innerHTML|outerHTML|srcdoc|insertAdjacentHTML|setHTMLUnsafe|createContextualFragment)\b|\beval\(|new Function|document\.write/;
      // A linha do Omit proíbe essas propriedades, por isso é ignorada.
      assert.doesNotMatch(codigo.replace(/Omit<.*>> = \{\},/g, ""), perigosos, arquivo);
    }
  });

  it("a página tem CSP sem 'unsafe-inline' nem 'unsafe-eval'", () => {
    const html = readFileSync(join(pasta, "index.html"), "utf8");
    assert.match(html, /default-src 'none'; script-src 'self'/);
    assert.doesNotMatch(html, /unsafe-/);
  });
});

describe("Validação, senha e sessão", () => {
  const campos = new CampanhaRepositorio(new ExecutorFalso()).campos;
  const validador = new Validador();

  it("recusa campo que a tela não pode definir", () => {
    assert.throws(() => validador.validar(campos, { nome: "x", status: "ativa", usuario_id: 99 }, true), /não permitido/);
  });

  it("recusa opção fora da lista e obrigatório vazio", () => {
    assert.throws(() => validador.validar(campos, { nome: "x", status: "hackeada" }, true), /opção inválida/);
    assert.throws(() => validador.validar(campos, { nome: "  ", status: "ativa" }, true), /ao menos/);
  });

  it("guarda hash bcrypt, não a senha", async () => {
    const senhas = new Senhas();
    const hash = await senhas.gerarHash("segredo-forte");
    assert.ok(hash.startsWith("$2b$12$") && !hash.includes("segredo"));
    const campoSenha = [{ nome: "senha", rotulo: "Senha", tipo: "senha" as const }];
    assert.throws(() => new Validador().validar(campoSenha, { senha: "1234567" }, true), /ao menos 8/);
    assert.throws(() => new Validador().validar(campoSenha, { senha: "á".repeat(37) }, true), /longa demais/);
    assert.equal(await senhas.conferir("segredo-forte", hash), true);
    assert.equal(await senhas.conferir("errada", hash), false);
    assert.equal(await senhas.conferir("qualquer", undefined), false);
  });

  it("recusa quem não fez login e expira por inatividade", () => {
    let agora = 0;
    const sessoes = new Sessoes(1000, () => agora);
    assert.throws(() => sessoes.usuarioId(1), /login/);
    sessoes.abrir(1, 5);
    assert.equal(sessoes.usuarioId(1), 5);
    agora = 5000;
    assert.throws(() => sessoes.usuarioId(1), /expirada/);
  });

  it("recusa login com acento e número apagado na edição", () => {
    assert.throws(() => validador.login("ádmin"), /sem acento/);
    const numero = [{ nome: "n", rotulo: "N", tipo: "inteiro" as const }];
    assert.throws(() => validador.validar(numero, { n: "" }, false), /informe um número/);
  });

  it("tentativas simultâneas também são bloqueadas no serviço de login", async () => {
    const usuarios = { credenciais: async () => undefined } as unknown as UsuarioRepositorio;
    const servico = new ServicoAutenticacao(usuarios, new Senhas(), new Sessoes(), new ControleTentativas(), validador);
    const resultados = await Promise.allSettled(Array.from({ length: 12 }, () => servico.entrar(1, "mestre", "errada")));
    const bloqueados = resultados.filter((r) => r.status === "rejected" && /Muitas tentativas/.test(String(r.reason)));
    assert.equal(bloqueados.length, 7);
  });

  it("bloqueia após 5 senhas erradas", () => {
    const controle = new ControleTentativas();
    for (let i = 0; i < 5; i++) controle.falhou("mestre");
    assert.throws(() => controle.verificar("MESTRE"), /Muitas tentativas/);
  });
});

describe("Conexão criptografada", () => {
  const base = { DB_USER: "u", DB_PASSWORD: "p", DB_NAME: "n", DB_SSL: "true" };

  it("confere o nome do servidor; com IP exige a autoridade", () => {
    assert.equal(Banco.configDoAmbiente({ ...base, DB_HOST: "db.exemplo.test" }).ssl?.verifyIdentity, true);
    assert.throws(() => Banco.configDoAmbiente({ ...base, DB_HOST: "10.0.0.1" }), /DB_SSL_CA/);
  });

  it("recusa valor desconhecido em DB_SSL em vez de conectar sem criptografia", () => {
    assert.throws(() => Banco.configDoAmbiente({ ...base, DB_HOST: "db.exemplo.test", DB_SSL: "TRUE" }), /DB_SSL deve ser/);
  });
});

describe("Script do banco", () => {
  it("mesa_rpg.sql tem as mesmas tabelas do schema.sql", () => {
    const tabelas = (arquivo: string) =>
      readFileSync(join("database", arquivo), "utf8").replace(/\r\n/g, "\n").match(/^CREATE TABLE[\s\S]*?;$/gm);
    assert.deepEqual(tabelas("mesa_rpg.sql"), tabelas("schema.sql"));
  });
});

describe("APIs", () => {
  it("o erro do Telegram não revela o token", async () => {
    const telegram = new TelegramCliente("123:segredo", async (url) => {
      throw new Error(`falha em ${url}`);
    });
    await assert.rejects(telegram.enviar("1", "oi"), (e: Error) => !e.message.includes("segredo"));
  });

  it("o CEP é validado antes de montar a URL", async () => {
    const viaCep = new ViaCepCliente(async () => assert.fail("não deveria chamar"));
    await assert.rejects(viaCep.buscar("../../x"), /8 dígitos/);
  });

  it("o tradutor une frases quebradas e mantém frases separadas", () => {
    assert.deepEqual(TradutorCliente.unirFrases("The dragon\nsleeps.\nBite: 2d6.\n\nEnd"), ["The dragon sleeps.", "Bite: 2d6.", "", "End"]);
  });

  it("textos longos são divididos para o tradutor", () => {
    const partes = TradutorCliente.dividir("dragão ".repeat(200));
    assert.ok(partes.length > 1);
    assert.ok(partes.every((p) => Buffer.byteLength(p) <= 450));
  });
});

describe("Regras de jogo", () => {
  it("calcula o nível pelo XP", () => {
    assert.equal(ServicoJogo.nivelPorXp(0), 1);
    assert.equal(ServicoJogo.nivelPorXp(300), 2);
    assert.equal(ServicoJogo.nivelPorXp(999_999), 20);
  });
});
