// Telas de CRUD com ações próprias (herdam de TelaCrud).
import type { Registro } from "../../shared/tipos";
import { Dom } from "../ui/Dom.js";
import { TelaCrud } from "./TelaCrud.js";

type Entradas = Map<string, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>;

/** Botão que preenche o endereço a partir do CEP (ViaCEP). */
function botaoCep(entradas: Entradas, destino: string): HTMLButtonElement {
  return Dom.botao("Buscar CEP", async () => {
    const dados = await Dom.abrir(window.mesa.externo.buscarCep(entradas.get("cep")!.value));
    entradas.get(destino)!.value = dados.endereco;
    Dom.aviso("Endereço preenchido.");
  });
}

export class TelaJogadores extends TelaCrud {
  static admin = false;

  protected extrasDoFormulario(entradas: Entradas): HTMLElement[] {
    const topico = entradas.get("ntfy_topico")!;
    return [
      botaoCep(entradas, "endereco"),
      Dom.botao("Gerar tópico ntfy", () => {
        if (!topico.value) topico.value = `rpg-${crypto.randomUUID()}`;
        topico.focus();
        Dom.aviso("Compartilhe o tópico apenas com o jogador e peça que ele o assine no ntfy.");
      }, "neutro"),
    ];
  }

  protected botoesExtras(): HTMLElement[] {
    if (!TelaJogadores.admin) return []; // o Main também recusa
    return [
      Dom.botao("Chat IDs do bot", async () => {
        const contatos = await Dom.abrir(window.mesa.externo.contatosTelegram());
        const linhas = contatos.map((c) => Dom.el("p", {}, `${c.nome}: ${c.chatId}`));
        const modal = Dom.modal(
          "Quem falou com o bot",
          ...(linhas.length ? linhas : [Dom.el("p", {}, "Ninguém ainda. Peça ao jogador para enviar /start ao bot.")]),
        );
        modal.caixa.append(Dom.botao("Fechar", modal.fechar, "neutro"));
      }, "neutro"),
    ];
  }
}

export class TelaSessoes extends TelaCrud {
  protected extrasDoFormulario(entradas: Entradas): HTMLElement[] {
    return [botaoCep(entradas, "local_endereco")];
  }

  protected acoesDaLinha(sessao: Registro, recarregar: () => Promise<void>): HTMLElement[] {
    if (sessao.status !== "realizada" || sessao.xp_distribuido) return [];
    return [
      Dom.botao("Dar XP", async () => {
        Dom.aviso(await Dom.abrir(window.mesa.jogo.distribuirXp(sessao.id)));
        await recarregar();
      }, "verde"),
    ];
  }
}

export class TelaPersonagens extends TelaCrud {
  protected acoesDaLinha(personagem: Registro): HTMLElement[] {
    return [Dom.botao("Ficha", () => this.ficha(personagem), "neutro")];
  }

  private async ficha(p: Registro): Promise<void> {
    const itens = (await Dom.abrir(window.mesa.crud.listar("itens", ""))).filter((i) => i.personagem_id === p.id);
    const retrato = Dom.el("img", { className: "retrato", alt: `Retrato de ${p.nome}` });
    const modificador = (v: number) => {
      const m = Math.floor((v - 10) / 2);
      return m >= 0 ? `+${m}` : String(m);
    };
    const atributos = ["forca", "destreza", "constituicao", "inteligencia", "sabedoria", "carisma"].map((a) =>
      Dom.el("div", { className: "caixa" }, Dom.el("h3", {}, a.slice(0, 3).toUpperCase()), `${p[a]} (${modificador(Number(p[a]))})`),
    );
    const blocos = Math.ceil((Number(p.pv_atual) / Number(p.pv_maximo)) * 20);
    const vida = Dom.el("div", { className: "pv" }, ...Array.from({ length: 20 }, (_, i) => Dom.el("i", { className: i < blocos ? "cheio" : "" })));
    const modal = Dom.modal(
      String(p.nome),
      retrato,
      Dom.el("p", {}, `${p.raca} ${p.classe} - nível ${p.nivel} - ${p.xp} XP`),
      vida,
      Dom.el("p", {}, `PV ${p.pv_atual}/${p.pv_maximo}`),
      Dom.el("div", { className: "grade" }, ...atributos),
      Dom.el("h2", {}, "Inventário"),
      ...(itens.length ? itens.map((i) => Dom.el("p", {}, `${i.quantidade}x ${i.nome} (${i.peso} kg)`)) : [Dom.el("p", { className: "fraco" }, "Mochila vazia.")]),
    );
    modal.caixa.append(Dom.botao("Fechar", modal.fechar, "neutro"));
    // O retrato vem depois: se a API falhar, a ficha continua funcionando.
    window.mesa.externo.retrato(String(p.avatar_semente || p.nome)).then((r) => {
      if (r.ok) retrato.src = r.dados;
      else retrato.alt = "Retrato indisponível";
    });
  }
}

export class TelaLembretes extends TelaCrud {
  protected colunasLeitura() {
    return [{ nome: "detalhe", rotulo: "Detalhe" }];
  }

  protected mensagemExclusao(): string {
    return "Excluir este aviso? Se a sessão for salva de novo, ele é recriado. Para não enviar, mude o status para cancelado.";
  }

  protected acoesDaLinha(lembrete: Registro, recarregar: () => Promise<void>): HTMLElement[] {
    return [
      Dom.botao("Enviar", async () => {
        if (lembrete.status === "enviado" && !(await Dom.confirmar("Este aviso já foi enviado. Enviar de novo?", "Reenviar"))) return;
        try {
          Dom.aviso(await Dom.abrir(window.mesa.jogo.enviarLembrete(lembrete.id)));
        } finally {
          await recarregar(); // mostra o status atualizado, mesmo em falha
        }
      }, "verde"),
    ];
  }
}
