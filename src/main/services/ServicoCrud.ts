import type { Dados, MetaEntidade, NomeEntidade, Opcao, Registro, UsuarioLogado } from "../../shared/tipos";
import type { Repositorio } from "../repositories/Repositorio";
import { AppError } from "../security/AppError";
import type { Validador } from "../security/Validador";

type Gancho = (usuarioId: number, id: number) => Promise<void>;

/** Porta única do CRUD: permissão por perfil, validação e dono das referências. */
export class ServicoCrud {
  private readonly repos = new Map<NomeEntidade, Repositorio>();
  private readonly aoSalvar = new Map<NomeEntidade, Gancho>();

  constructor(repositorios: Repositorio[], private readonly validador: Validador) {
    for (const repo of repositorios) this.repos.set(repo.tabela, repo);
  }

  depoisDeSalvar(entidade: NomeEntidade, gancho: Gancho): void {
    this.aoSalvar.set(entidade, gancho);
  }

  meta(usuario: UsuarioLogado): MetaEntidade[] {
    return [...this.repos.values()]
      .filter((r) => r.tabela !== "usuarios" || usuario.perfil === "admin")
      .map((r) => ({ nome: r.tabela, campos: r.campos }));
  }

  listar(usuario: UsuarioLogado, entidade: unknown, busca: unknown): Promise<Registro[]> {
    return this.repo(usuario, entidade).listar(usuario.id, this.validador.texto(busca ?? "", "Busca", 100));
  }

  /** Falha se o registro não existir ou não for do usuário. */
  exigir(usuario: UsuarioLogado, entidade: NomeEntidade, id: number): Promise<Registro> {
    return this.repo(usuario, entidade).exigir(usuario.id, id);
  }

  opcoes(usuario: UsuarioLogado, entidade: unknown): Promise<Opcao[]> {
    return this.repo(usuario, entidade).opcoes(usuario.id);
  }

  async criar(usuario: UsuarioLogado, entidade: unknown, entrada: unknown): Promise<number> {
    const repo = this.repo(usuario, entidade);
    const dados = await this.validarTudo(usuario, repo, entrada, true);
    const id = await repo.criar(usuario.id, dados);
    await this.executarGancho(repo.tabela, usuario.id, id);
    return id;
  }

  async atualizar(usuario: UsuarioLogado, entidade: unknown, id: unknown, entrada: unknown): Promise<void> {
    const repo = this.repo(usuario, entidade);
    const chave = this.validador.id(id);
    const dados = await this.validarTudo(usuario, repo, entrada, false);
    await repo.atualizar(usuario.id, chave, dados);
    await this.executarGancho(repo.tabela, usuario.id, chave);
  }

  excluir(usuario: UsuarioLogado, entidade: unknown, id: unknown): Promise<void> {
    return this.repo(usuario, entidade).excluir(usuario.id, this.validador.id(id));
  }

  /** O registro já foi salvo: um erro aqui não pode parecer que ele não foi. */
  private async executarGancho(entidade: NomeEntidade, usuarioId: number, id: number): Promise<void> {
    try {
      await this.aoSalvar.get(entidade)?.(usuarioId, id);
    } catch (erro) {
      console.error(`Falha na rotina pós-salvamento de ${entidade}: ${(erro as { code?: string }).code ?? "erro"}`);
    }
  }

  private repo(usuario: UsuarioLogado, entidade: unknown): Repositorio {
    // O Map funciona como lista de permissão: nome desconhecido nunca chega ao SQL.
    const repo = this.repos.get(entidade as NomeEntidade);
    if (!repo) throw new AppError("Entidade desconhecida.");
    if (repo.tabela === "usuarios" && usuario.perfil !== "admin") {
      throw new AppError("Apenas administradores gerenciam usuários.");
    }
    return repo;
  }

  private async validarTudo(usuario: UsuarioLogado, repo: Repositorio, entrada: unknown, criando: boolean): Promise<Dados> {
    const dados = this.validador.validar(repo.campos, entrada, criando);
    // Toda referência precisa apontar para um registro do próprio usuário.
    for (const campo of repo.campos) {
      const valor = dados[campo.nome];
      if (campo.referencia && valor != null) {
        await this.repo(usuario, campo.referencia).exigir(usuario.id, Number(valor));
      }
    }
    return dados;
  }
}
