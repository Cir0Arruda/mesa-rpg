import type { MetaEntidade, NomeEntidade, UsuarioLogado } from "../shared/tipos";
import { TelaJogadores, TelaLembretes, TelaPersonagens, TelaSessoes } from "./telas/especializadas.js";
import { TelaCombate, TelaGrimorio, TelaPainel, TelaTradutor } from "./telas/ferramentas.js";
import type { Tela } from "./telas/Tela.js";
import { TelaCrud } from "./telas/TelaCrud.js";
import { Dom } from "./ui/Dom.js";
import { Icones, NomeIcone } from "./ui/Icones.js";

interface ItemMenu {
  icone: NomeIcone;
  tela: Tela;
}

/** Controla login, menu e troca de telas. */
class App {
  private readonly raiz = document.getElementById("raiz")!;

  async iniciar(): Promise<void> {
    window.addEventListener("deslogar", () => void this.telaLogin());
    await this.telaLogin();
  }

  private async telaLogin(): Promise<void> {
    document.querySelectorAll(".fundo-modal").forEach((m) => m.remove());
    try {
      await window.mesa.auth.sair(); // recarregar a tela também encerra a sessão no Main
      const primeiroAcesso = await Dom.abrir(window.mesa.auth.precisaCriarAdmin());
      this.raiz.replaceChildren(this.formularioLogin(primeiroAcesso));
    } catch (erro) {
      Dom.erro(erro);
    }
  }

  private formularioLogin(primeiroAcesso: boolean): HTMLElement {
    const login = Dom.el("input", { required: true, maxLength: 40, autocomplete: "off" });
    const nome = Dom.el("input", { maxLength: 80 });
    const senha = Dom.el("input", { type: "password", required: true, maxLength: 72 });
    const form = Dom.el(
      "form",
      { className: "caixa" },
      Icones.criar("d20", "icone grande"),
      Dom.el("h1", {}, "Mesa de RPG"),
      Dom.el("p", { className: "fraco" }, primeiroAcesso ? "Primeiro acesso: crie o administrador." : "Identifique-se, mestre."),
      Dom.campo("Login", login),
      primeiroAcesso && Dom.campo("Seu nome", nome),
      Dom.campo(primeiroAcesso ? "Senha (mínimo 8)" : "Senha", senha),
      Dom.el("button", { type: "submit" }, primeiroAcesso ? "Criar" : "Entrar"),
    );
    form.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      try {
        if (primeiroAcesso) {
          await Dom.abrir(window.mesa.auth.criarAdmin({ login: login.value, nome: nome.value, senha: senha.value }));
          Dom.aviso("Administrador criado. Entre com ele.");
          await this.telaLogin();
        } else {
          await this.principal(await Dom.abrir(window.mesa.auth.entrar(login.value, senha.value)));
        }
      } catch (erro) {
        senha.value = "";
        Dom.erro(erro);
      }
    });
    return Dom.el("div", { className: "login" }, form);
  }

  private async principal(usuario: UsuarioLogado): Promise<void> {
    const meta = new Map<NomeEntidade, MetaEntidade>((await Dom.abrir(window.mesa.crud.meta())).map((m) => [m.nome, m]));
    TelaJogadores.admin = usuario.perfil === "admin";
    const itens = this.itensDoMenu(meta);
    const titulo = Dom.el("h1", {});
    const area = Dom.el("div", { className: "conteudo" });
    const menu = Dom.el("nav", { className: "menu" }, Dom.el("div", { className: "marca" }, "Mesa de RPG"));

    const abrir = async (item: ItemMenu, botao: HTMLButtonElement) => {
      menu.querySelectorAll("button").forEach((b) => b.classList.remove("ativo"));
      botao.classList.add("ativo");
      titulo.textContent = item.tela.titulo;
      // Cada troca usa um contêiner novo: uma tela lenta não sobrescreve a atual.
      const conteudo = Dom.el("div", { className: "conteudo" });
      areaAtual.replaceWith(conteudo);
      areaAtual = conteudo;
      await item.tela.desenhar(conteudo);
    };
    let areaAtual: HTMLElement = area;

    const botoes = itens.map((item) => {
      const botao: HTMLButtonElement = Dom.el("button", { type: "button" }, Icones.criar(item.icone), item.tela.titulo);
      botao.addEventListener("click", () => abrir(item, botao).catch(Dom.erro));
      return botao;
    });
    menu.append(...botoes);

    const sair = Dom.botao("Sair", async () => {
      await window.mesa.auth.sair();
      await this.telaLogin();
    }, "neutro");
    const topo = Dom.el("header", { className: "topo" }, titulo, Dom.el("div", { className: "barra" }, `${usuario.nome} (${usuario.perfil})`, sair));
    this.raiz.replaceChildren(Dom.el("div", { className: "app" }, menu, Dom.el("main", { className: "principal" }, topo, area)));
    await abrir(itens[0]!, botoes[0]!);
  }

  private itensDoMenu(meta: Map<NomeEntidade, MetaEntidade>): ItemMenu[] {
    type Classe = new (titulo: string, meta: MetaEntidade) => TelaCrud;
    const crud = (icone: NomeIcone, titulo: string, nome: NomeEntidade, Tipo: Classe = TelaCrud): ItemMenu[] => {
      const m = meta.get(nome);
      return m ? [{ icone, tela: new Tipo(titulo, m) }] : [];
    };
    return [
      { icone: "casa", tela: new TelaPainel() },
      ...crud("mapa", "Campanhas", "campanhas"),
      ...crud("pessoa", "Jogadores", "jogadores", TelaJogadores),
      ...crud("elo", "Participações", "campanha_jogadores"),
      ...crud("escudo", "Personagens", "personagens", TelaPersonagens),
      ...crud("mochila", "Inventário", "itens"),
      ...crud("livro", "Sessões", "sessoes", TelaSessoes),
      ...crud("caveira", "Bestiário", "criaturas"),
      ...crud("espada", "Encontros", "sessao_criaturas"),
      ...crud("sino", "Lembretes", "lembretes", TelaLembretes),
      { icone: "magia", tela: new TelaGrimorio() },
      { icone: "balao", tela: new TelaTradutor() },
      { icone: "d20", tela: new TelaCombate() },
      ...crud("chave", "Usuários", "usuarios"),
    ];
  }
}

void new App().iniciar();
