import type { Campo, Dados, UsuarioLogado } from "../../shared/tipos";
import type { Executor, Parametro } from "../database/Banco";
import { AppError } from "../security/AppError";
import type { Senhas } from "../security/Senhas";
import { Validador } from "../security/Validador";
import { Repositorio } from "./Repositorio";

/** Só administradores chegam aqui pelo CRUD (conferido no ServicoCrud). */
export class UsuarioRepositorio extends Repositorio {
  readonly tabela = "usuarios";
  readonly campos: Campo[] = [
    { nome: "login", rotulo: "Login", tipo: "texto", obrigatorio: true, max: 40, naTabela: true },
    { nome: "nome", rotulo: "Nome", tipo: "texto", obrigatorio: true, max: 80, naTabela: true },
    { nome: "senha", rotulo: "Senha", tipo: "senha", obrigatorio: true },
    { nome: "perfil", rotulo: "Perfil", tipo: "opcao", opcoes: ["mestre", "admin"], obrigatorio: true, padrao: "mestre", naTabela: true },
  ];
  protected readonly rotuloSql = "t.nome";
  protected readonly escopo = "1 = 1";

  constructor(db: Executor, private readonly senhas: Senhas) {
    super(db);
  }

  protected parametrosEscopo(): Parametro[] {
    return [];
  }

  /** "senha" não é coluna: vira "senha_hash". O hash nunca é selecionado para a tela. */
  protected async preparar(usuarioId: number, dados: Dados, id?: number): Promise<Dados> {
    if (id === usuarioId) {
      const atual = await this.exigir(usuarioId, id);
      if (atual.perfil !== dados.perfil) throw new AppError("Você não pode mudar o próprio perfil.");
    }
    new Validador().login(dados.login);
    const { senha, ...resto } = dados;
    return senha ? { ...resto, senha_hash: await this.senhas.gerarHash(String(senha)) } : resto;
  }

  async excluir(usuarioId: number, id: number): Promise<void> {
    // Como ninguém exclui a si mesmo, sempre sobra ao menos um administrador.
    if (id === usuarioId) throw new AppError("Você não pode excluir o próprio usuário.");
    await super.excluir(usuarioId, id);
  }

  async total(): Promise<number> {
    const [linha] = await this.db.consultar<{ total: number }>("SELECT COUNT(*) AS total FROM usuarios");
    return Number(linha?.total ?? 0);
  }

  /** Uso interno do Main (o hash nunca é devolvido para a tela). */
  async porId(id: number): Promise<(UsuarioLogado & { senha_hash: string }) | undefined> {
    const linhas = await this.db.consultar<UsuarioLogado & { senha_hash: string }>(
      "SELECT id, login, nome, perfil, senha_hash FROM usuarios WHERE id = ?",
      [id],
    );
    return linhas[0];
  }

  async credenciais(login: string): Promise<(UsuarioLogado & { senha_hash: string }) | undefined> {
    const linhas = await this.db.consultar<UsuarioLogado & { senha_hash: string }>(
      "SELECT id, login, nome, perfil, senha_hash FROM usuarios WHERE login = ?",
      [login],
    );
    return linhas[0];
  }
}
