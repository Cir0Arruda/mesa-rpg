import type { UsuarioLogado } from "../../shared/tipos";
import type { UsuarioRepositorio } from "../repositories/UsuarioRepositorio";
import { AppError } from "../security/AppError";
import type { Senhas } from "../security/Senhas";
import type { ControleTentativas, Sessoes } from "../security/Sessoes";
import type { Validador } from "../security/Validador";

export class ServicoAutenticacao {
  constructor(
    private readonly usuarios: UsuarioRepositorio,
    private readonly senhas: Senhas,
    private readonly sessoes: Sessoes,
    private readonly tentativas: ControleTentativas,
    private readonly validador: Validador,
  ) {}

  async precisaCriarAdmin(): Promise<boolean> {
    return (await this.usuarios.total()) === 0;
  }

  private criandoAdmin = false;

  /** Só funciona com o banco vazio. Não existe usuário ou senha padrão. */
  async criarAdmin(entrada: unknown): Promise<void> {
    if (this.criandoAdmin) throw new AppError("O administrador já está sendo criado.");
    this.criandoAdmin = true;
    try {
      if (!(await this.precisaCriarAdmin())) throw new AppError("O administrador já foi criado.");
      const dados = this.validador.validar(this.usuarios.campos, { ...(entrada as object), perfil: "admin" }, true);
      await this.usuarios.criar(0, dados);
    } finally {
      this.criandoAdmin = false;
    }
  }

  async entrar(janelaId: number, login: unknown, senha: unknown): Promise<UsuarioLogado> {
    const nome = this.validador.login(login);
    if (typeof senha !== "string" || senha.length > 200) throw new AppError("Usuário ou senha inválidos.");
    // Conta a tentativa ANTES de qualquer await: pedidos simultâneos não escapam do limite.
    this.tentativas.verificar(nome);
    this.tentativas.falhou(nome);
    const conta = await this.usuarios.credenciais(nome);
    const confere = await this.senhas.conferir(senha, conta?.senha_hash);
    if (!conta || !confere) throw new AppError("Usuário ou senha inválidos.");
    this.tentativas.limpar(nome);
    this.sessoes.abrir(janelaId, conta.id, conta.senha_hash);
    return { id: conta.id, login: conta.login, nome: conta.nome, perfil: conta.perfil };
  }

  sair(janelaId: number): void {
    this.sessoes.fechar(janelaId);
  }

  /** Relê o usuário a cada chamada: se foi excluído ou mudou de perfil, vale na hora. */
  async usuarioAtual(janelaId: number): Promise<UsuarioLogado> {
    const conta = await this.usuarios.porId(this.sessoes.usuarioId(janelaId));
    if (!conta || conta.senha_hash !== this.sessoes.marca(janelaId)) {
      this.sessoes.fechar(janelaId);
      throw new AppError("Faça login para continuar.");
    }
    return { id: conta.id, login: conta.login, nome: conta.nome, perfil: conta.perfil };
  }
}
