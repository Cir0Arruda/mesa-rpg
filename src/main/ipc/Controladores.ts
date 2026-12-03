import { ipcMain, IpcMainInvokeEvent } from "electron";
import type { Resposta, UsuarioLogado } from "../../shared/tipos";
import type { Aplicacao } from "../Aplicacao";
import { AppError } from "../security/AppError";

type Acao = (evento: IpcMainInvokeEvent, ...args: unknown[]) => unknown;
type AcaoLogada = (usuario: UsuarioLogado, ...args: unknown[]) => unknown;

/** Registra os canais IPC. Todo canal confere a origem; quase todos exigem login. */
export class Controladores {
  constructor(private readonly app: Aplicacao, private readonly urlDaTela: string) {}

  registrar(): void {
    const { autenticacao: auth, crud, validador, jogo, lembretes } = this.app;

    // Únicos canais sem login.
    this.publico("auth:precisaCriarAdmin", () => auth.precisaCriarAdmin());
    this.publico("auth:criarAdmin", (_e, dados) => auth.criarAdmin(dados));
    this.publico("auth:entrar", (e, login, senha) => auth.entrar(e.sender.id, login, senha));
    this.publico("auth:sair", (e) => auth.sair(e.sender.id));

    this.logado("crud:meta", (u) => crud.meta(u));
    this.logado("crud:listar", (u, entidade, busca) => crud.listar(u, entidade, busca));
    this.logado("crud:opcoes", (u, entidade) => crud.opcoes(u, entidade));
    this.logado("crud:criar", (u, entidade, dados) => crud.criar(u, entidade, dados));
    this.logado("crud:atualizar", (u, entidade, id, dados) => crud.atualizar(u, entidade, id, dados));
    this.logado("crud:excluir", (u, entidade, id) => crud.excluir(u, entidade, id));

    this.logado("externo:magias", (_u, nome) => this.app.regras.magias(validador.texto(nome, "Nome", 60, 2)));
    this.logado("externo:monstros", (_u, nome) => this.app.regras.monstros(validador.texto(nome, "Nome", 60, 2)));
    this.logado("externo:traduzir", (_u, texto, sentido) =>
      this.app.tradutor.traduzir(validador.texto(texto, "Texto", 5000, 1), sentido === "pt-en" ? "pt-en" : "en-pt"),
    );
    this.logado("externo:cep", (_u, cep) => this.app.viaCep.buscar(validador.texto(cep, "CEP", 9, 8)));
    this.logado("externo:retrato", (_u, semente) => this.app.retratos.gerar(validador.texto(semente, "Semente", 60, 1)));
    this.logado("externo:contatosTelegram", (u) => {
      // O bot é um só: apenas o administrador vê quem escreveu para ele.
      if (u.perfil !== "admin") throw new AppError("Apenas o administrador vê os contatos do bot.");
      return this.app.telegram.contatos();
    });

    this.logado("jogo:painel", (u) => jogo.painel(u.id));
    this.logado("jogo:distribuirXp", (u, sessaoId) => jogo.distribuirXp(u.id, validador.id(sessaoId)));
    this.logado("jogo:enviarLembrete", async (u, lembreteId) => {
      const id = validador.id(lembreteId);
      await crud.exigir(u, "lembretes", id); // recusa id de outro mestre
      return lembretes.enviarAgora(id);
    });
  }

  private publico(canal: string, acao: Acao): void {
    ipcMain.handle(canal, async (evento, ...args): Promise<Resposta<unknown>> => {
      try {
        this.conferirOrigem(evento);
        return { ok: true, dados: (await acao(evento, ...args)) ?? null };
      } catch (erro) {
        return { ok: false, erro: Controladores.mensagem(canal, erro) };
      }
    });
  }

  private logado(canal: string, acao: AcaoLogada): void {
    this.publico(canal, async (evento, ...args) => acao(await this.app.autenticacao.usuarioAtual(evento.sender.id), ...args));
  }

  /** Só aceita chamadas do quadro principal da nossa própria página. */
  private conferirOrigem(evento: IpcMainInvokeEvent): void {
    const quadro = evento.senderFrame;
    if (!quadro || quadro !== evento.sender.mainFrame || quadro.url !== this.urlDaTela) {
      throw new AppError("Origem não autorizada.");
    }
  }

  /** A tela recebe mensagem amigável; detalhes do banco não vazam. */
  private static mensagem(canal: string, erro: unknown): string {
    if (erro instanceof AppError) return erro.message;
    const codigo = (erro as { code?: string }).code;
    if (codigo === "ER_DUP_ENTRY") return "Já existe um registro igual (login ou vínculo repetido).";
    console.error(`[${canal}] ${codigo ?? (erro as Error).name}`);
    return "Erro interno. Confira se o banco de dados está ligado.";
  }
}
