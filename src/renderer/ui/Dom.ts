// Criação segura de elementos: texto entra só como texto (nunca innerHTML), contra XSS.
import type { ApiMesa, Resposta } from "../../shared/tipos";

declare global {
  interface Window {
    mesa: ApiMesa;
  }
}

type Filho = Node | string | number | null | undefined | false;

export class Dom {
  static el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    // innerHTML e outerHTML ficam fora do tipo: não compilam nem por aqui.
    props: Partial<Omit<HTMLElementTagNameMap[K], "innerHTML" | "outerHTML">> = {},
    ...filhos: Filho[]
  ): HTMLElementTagNameMap[K] {
    const elemento = Object.assign(document.createElement(tag), props);
    for (const filho of filhos) {
      if (filho === null || filho === undefined || filho === false) continue;
      elemento.append(filho instanceof Node ? filho : document.createTextNode(String(filho)));
    }
    return elemento;
  }

  static botao(texto: string, aoClicar: () => unknown, classe = ""): HTMLButtonElement {
    const botao = Dom.el("button", { type: "button", className: classe }, texto);
    botao.addEventListener("click", async () => {
      botao.disabled = true; // evita clique duplo durante a chamada
      try {
        await aoClicar();
      } catch (erro) {
        Dom.erro(erro);
      } finally {
        botao.disabled = false;
      }
    });
    return botao;
  }

  static campo(rotulo: string, entrada: HTMLElement, classe = ""): HTMLLabelElement {
    return Dom.el("label", { className: classe }, rotulo, entrada);
  }

  static aviso(texto: string, erro = false): void {
    const caixa = Dom.el("div", { className: erro ? "aviso erro" : "aviso" }, texto);
    document.getElementById("avisos")!.append(caixa);
    setTimeout(() => caixa.remove(), 5000);
  }

  static erro(erro: unknown): void {
    Dom.aviso(erro instanceof Error ? erro.message : "Algo deu errado.", true);
  }

  /** Abre a resposta do Main: devolve os dados ou lança o erro. */
  static async abrir<T>(chamada: Promise<Resposta<T>>): Promise<T> {
    const resposta = await chamada;
    if (resposta.ok) return resposta.dados;
    if (/Faça login|Sessão expirada/.test(resposta.erro)) window.dispatchEvent(new Event("deslogar"));
    throw new Error(resposta.erro);
  }

  static modal(titulo: string, ...conteudo: Filho[]): { fechar: () => void; caixa: HTMLElement } {
    const caixa = Dom.el("div", { className: "caixa modal", role: "dialog" }, Dom.el("h2", {}, titulo), ...conteudo);
    const fundo = Dom.el("div", { className: "fundo-modal" }, caixa);
    document.body.append(fundo);
    return { fechar: () => fundo.remove(), caixa };
  }

  /** Confirmação antes de ações destrutivas (Aula 5). */
  static confirmar(mensagem: string, acao = "Excluir"): Promise<boolean> {
    return new Promise((resolver) => {
      const modal = Dom.modal("Confirmar", Dom.el("p", {}, mensagem));
      const responder = (valor: boolean) => {
        modal.fechar();
        resolver(valor);
      };
      modal.caixa.append(
        Dom.el("div", { className: "barra" }, Dom.botao("Cancelar", () => responder(false), "neutro"), Dom.botao(acao, () => responder(true), "perigo")),
      );
    });
  }

  static dataBr(valor: unknown): string {
    const p = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/.exec(String(valor));
    return p ? `${p[3]}/${p[2]}/${p[1]} ${p[4]}` : String(valor ?? "");
  }
}
