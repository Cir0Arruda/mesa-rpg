import type { Campo, Dados, NomeEntidade, Opcao, Registro } from "../../shared/tipos";
import type { Executor, Parametro } from "../database/Banco";
import { AppError } from "../security/AppError";

/**
 * CRUD genérico. Cada entidade herda e declara tabela, campos, rótulo e escopo do dono.
 * Os nomes de tabela e coluna vêm sempre do código; valores do usuário vão só por "?".
 */
export abstract class Repositorio {
  abstract readonly tabela: NomeEntidade;
  abstract readonly campos: Campo[];
  /** Expressão SQL que descreve um registro nas listas de seleção. */
  protected abstract readonly rotuloSql: string;
  /** Condição que limita aos dados do usuário. Tem exatamente um "?" (o id dele). */
  protected abstract readonly escopo: string;

  /** Expressões extras pesquisadas na busca (nomes de registros relacionados). */
  protected readonly buscaExtra: string[] = [];

  constructor(protected readonly db: Executor) {}

  async listar(usuarioId: number, busca = ""): Promise<Registro[]> {
    const parametros: Parametro[] = this.parametrosEscopo(usuarioId);
    let filtro = "";
    const colunas = this.campos.filter((c) => c.tipo === "texto" || c.tipo === "textoLongo");
    if (busca) {
      const termo = `%${Repositorio.escaparLike(busca)}%`;
      // O rótulo entra na busca para achar registros que só têm referências.
      const alvos = [this.rotuloSql, ...this.buscaExtra, ...colunas.map((c) => `t.${c.nome}`)];
      filtro = ` AND (${alvos.map((a) => `${a} LIKE ?`).join(" OR ")})`;
      parametros.push(...alvos.map(() => termo));
    }
    return this.db.consultar<Registro>(
      `SELECT ${this.colunasSelect()} FROM ${this.tabela} t WHERE ${this.escopo}${filtro} ORDER BY t.id DESC LIMIT 500`,
      parametros,
    );
  }

  async obter(usuarioId: number, id: number): Promise<Registro | undefined> {
    const linhas = await this.db.consultar<Registro>(
      `SELECT ${this.colunasSelect()} FROM ${this.tabela} t WHERE t.id = ? AND ${this.escopo}`,
      [id, ...this.parametrosEscopo(usuarioId)],
    );
    return linhas[0];
  }

  /** Garante que o registro existe E é do usuário (contra acesso a dados de outro mestre). */
  async exigir(usuarioId: number, id: number): Promise<Registro> {
    const registro = await this.obter(usuarioId, id);
    if (!registro) throw new AppError("Registro não encontrado.");
    return registro;
  }

  async opcoes(usuarioId: number): Promise<Opcao[]> {
    return this.db.consultar<Opcao>(
      `SELECT t.id AS id, ${this.rotuloSql} AS rotulo FROM ${this.tabela} t WHERE ${this.escopo} ORDER BY rotulo LIMIT 1000`,
      this.parametrosEscopo(usuarioId),
    );
  }

  async criar(usuarioId: number, dados: Dados): Promise<number> {
    const linha = { ...(await this.preparar(usuarioId, dados)), ...this.colunasDoDono(usuarioId) };
    const colunas = Object.keys(linha);
    const { id } = await this.db.executar(
      `INSERT INTO ${this.tabela} (${colunas.join(", ")}) VALUES (${colunas.map(() => "?").join(", ")})`,
      Object.values(linha),
    );
    return id;
  }

  async atualizar(usuarioId: number, id: number, dados: Dados): Promise<void> {
    await this.exigir(usuarioId, id);
    const linha = await this.preparar(usuarioId, dados, id);
    const colunas = Object.keys(linha);
    await this.db.executar(`UPDATE ${this.tabela} SET ${colunas.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`, [
      ...Object.values(linha),
      id,
    ]);
  }

  async excluir(usuarioId: number, id: number): Promise<void> {
    await this.exigir(usuarioId, id);
    await this.db.executar(`DELETE FROM ${this.tabela} WHERE id = ?`, [id]);
  }

  /** Ponto de extensão para regras da entidade (polimorfismo). */
  protected async preparar(_usuarioId: number, dados: Dados, _id?: number): Promise<Dados> {
    return dados;
  }

  /** Colunas preenchidas pelo sistema na criação (nunca pela tela). */
  protected colunasDoDono(_usuarioId: number): Dados {
    return {};
  }

  protected parametrosEscopo(usuarioId: number): Parametro[] {
    return [usuarioId];
  }

  protected colunasSelect(): string {
    const visiveis = this.campos.filter((c) => c.tipo !== "senha").map((c) => `t.${c.nome}`);
    return ["t.id", ...visiveis].join(", ");
  }

  static escaparLike(texto: string): string {
    return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
  }
}
