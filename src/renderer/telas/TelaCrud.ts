import type { Campo, Dados, MetaEntidade, Opcao, Registro, Valor } from "../../shared/tipos";
import { Dom } from "../ui/Dom.js";
import { Tela } from "./Tela.js";

type Entrada = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Tela de CRUD montada a partir da descrição dos campos enviada pelo Main. */
export class TelaCrud extends Tela {
  private rotulos = new Map<string, Map<number, string>>();
  private busca = "";

  constructor(readonly titulo: string, protected readonly meta: MetaEntidade) {
    super();
  }

  async desenhar(area: HTMLElement): Promise<void> {
    await this.carregarRotulos();
    const lista = Dom.el("div", { className: "caixa tabela" });
    const busca = Dom.el("input", { type: "search", placeholder: "Buscar...", value: this.busca, maxLength: 100 });
    const recarregar = async () => {
      this.busca = busca.value;
      await this.carregarRotulos();
      await this.listar(lista, recarregar);
    };
    busca.addEventListener("keydown", (e) => {
      if (e.key === "Enter") recarregar().catch(Dom.erro);
    });
    const barra = Dom.el(
      "div",
      { className: "barra" },
      busca,
      Dom.botao("Buscar", recarregar, "neutro"),
      Dom.botao("+ Novo", () => this.formulario(null, recarregar), "verde"),
      ...this.botoesExtras(),
    );
    area.replaceChildren(barra, lista);
    await this.listar(lista, recarregar);
  }

  /** Subclasses acrescentam ações próprias (polimorfismo). */
  protected botoesExtras(): HTMLElement[] {
    return [];
  }
  protected acoesDaLinha(_registro: Registro, _recarregar: () => Promise<void>): HTMLElement[] {
    return [];
  }
  protected extrasDoFormulario(_entradas: Map<string, Entrada>): HTMLElement[] {
    return [];
  }
  /** Colunas calculadas pelo Main, só para leitura. */
  protected colunasLeitura(): { nome: string; rotulo: string }[] {
    return [];
  }
  protected mensagemExclusao(): string {
    return "Excluir este registro? Os dados ligados a ele também são apagados. Essa ação não pode ser desfeita.";
  }

  /** Ficha somente leitura, para consultar durante o jogo sem risco de alterar. */
  private ver(registro: Registro): void {
    const linhas = this.meta.campos
      .filter((c) => c.tipo !== "senha")
      .map((c) => Dom.el("p", { className: "pre" }, `${c.rotulo}: ${this.formatar(c, registro[c.nome] ?? null)}`));
    const modal = Dom.modal(this.titulo, ...linhas);
    modal.caixa.append(Dom.botao("Fechar", modal.fechar, "neutro"));
  }

  private async carregarRotulos(): Promise<void> {
    for (const campo of this.meta.campos) {
      if (!campo.referencia) continue;
      const opcoes: Opcao[] = await Dom.abrir(window.mesa.crud.opcoes(campo.referencia));
      this.rotulos.set(campo.nome, new Map(opcoes.map((o) => [o.id, o.rotulo])));
    }
  }

  private async listar(destino: HTMLElement, recarregar: () => Promise<void>): Promise<void> {
    const registros = await Dom.abrir(window.mesa.crud.listar(this.meta.nome, this.busca));
    if (registros.length === 0) {
      destino.replaceChildren(Dom.el("p", { className: "fraco" }, "Nada por aqui ainda. Clique em + Novo."));
      return;
    }
    const colunas = this.meta.campos.filter((c) => c.naTabela);
    const extras = this.colunasLeitura();
    const cabecalho = Dom.el("tr", {}, ...[...colunas, ...extras].map((c) => Dom.el("th", {}, c.rotulo)), Dom.el("th", {}, "Ações"));
    const linhas = registros.map((registro) =>
      Dom.el(
        "tr",
        {},
        ...colunas.map((c) => Dom.el("td", {}, this.formatar(c, registro[c.nome] ?? null))),
        ...extras.map((c) => Dom.el("td", {}, String(registro[c.nome] ?? "-"))),
        Dom.el(
          "td",
          {},
          Dom.el(
            "div",
            { className: "barra" },
            ...this.acoesDaLinha(registro, recarregar),
            Dom.botao("Ver", () => this.ver(registro), "neutro"),
            Dom.botao("Editar", () => this.formulario(registro, recarregar)),
            Dom.botao("Excluir", () => this.excluir(registro, recarregar), "perigo"),
          ),
        ),
      ),
    );
    destino.replaceChildren(Dom.el("table", {}, Dom.el("thead", {}, cabecalho), Dom.el("tbody", {}, ...linhas)));
  }

  private formatar(campo: Campo, valor: Valor): string {
    if (campo.tipo === "booleano") return valor ? "Sim" : "Não";
    if (valor === null) return "-";
    if (campo.referencia) return this.rotulos.get(campo.nome)?.get(Number(valor)) ?? `#${valor}`;
    if (campo.tipo === "dataHora") return Dom.dataBr(valor);
    return String(valor);
  }

  private async excluir(registro: Registro, recarregar: () => Promise<void>): Promise<void> {
    const confirmado = await Dom.confirmar(this.mensagemExclusao());
    if (!confirmado) return;
    await Dom.abrir(window.mesa.crud.excluir(this.meta.nome, registro.id));
    Dom.aviso("Excluído.");
    await recarregar();
  }

  /** Formulário usado para criar e editar. */
  protected formulario(registro: Registro | null, recarregar: () => Promise<void>, iniciais: Dados = {}): void {
    const entradas = new Map<string, Entrada>();
    const form = Dom.el("form", { className: "formulario" });
    for (const campo of this.meta.campos) {
      const valor = registro ? (registro[campo.nome] ?? null) : (iniciais[campo.nome] ?? campo.padrao ?? null);
      const entrada = this.criarEntrada(campo, valor, registro !== null);
      entradas.set(campo.nome, entrada);
      const classe = campo.tipo === "booleano" ? "linha" : campo.tipo === "textoLongo" ? "largo" : "";
      const rotulo = campo.rotulo + (campo.obrigatorio && !(registro && campo.tipo === "senha") ? " *" : "");
      form.append(Dom.campo(rotulo, entrada, classe));
    }
    const modal = Dom.modal(`${registro ? "Editar" : "Novo"} - ${this.titulo}`, form);
    const salvar = Dom.el("button", { type: "submit", className: "verde" }, "Salvar");
    form.append(
      Dom.el("div", { className: "barra largo" }, ...this.extrasDoFormulario(entradas), Dom.botao("Cancelar", modal.fechar, "neutro"), salvar),
    );
    form.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      salvar.disabled = true;
      try {
        const dados = this.ler(entradas);
        if (registro) await Dom.abrir(window.mesa.crud.atualizar(this.meta.nome, registro.id, dados));
        else await Dom.abrir(window.mesa.crud.criar(this.meta.nome, dados));
        modal.fechar();
        Dom.aviso("Salvo.");
        await recarregar();
      } catch (erro) {
        Dom.erro(erro);
      } finally {
        salvar.disabled = false;
      }
    });
  }

  private criarEntrada(campo: Campo, valor: Valor, editando: boolean): Entrada {
    const texto = valor === null ? "" : String(valor);
    if (campo.tipo === "opcao" || campo.tipo === "referencia") {
      const opcoes: [string, string][] = campo.opcoes
        ? campo.opcoes.map((o) => [o, o])
        : [...(this.rotulos.get(campo.nome) ?? [])].map(([id, rotulo]) => [String(id), rotulo]);
      const select = Dom.el("select", {}, Dom.el("option", { value: "" }, "Selecione..."), ...opcoes.map(([v, r]) => Dom.el("option", { value: v }, r)));
      select.value = texto;
      return select;
    }
    if (campo.tipo === "textoLongo") return Dom.el("textarea", { value: texto, maxLength: campo.max ?? 5000 });
    if (campo.tipo === "booleano") return Dom.el("input", { type: "checkbox", checked: Boolean(valor) });
    if (campo.tipo === "senha") {
      return Dom.el("input", { type: "password", placeholder: editando ? "em branco = não mudar" : "mínimo 8", maxLength: 72 });
    }
    if (campo.tipo === "dataHora") return Dom.el("input", { type: "datetime-local", value: texto.slice(0, 16).replace(" ", "T") });
    const numerico = campo.tipo === "inteiro" || campo.tipo === "decimal";
    const input = Dom.el("input", { type: numerico ? "number" : "text", value: texto });
    if (numerico) {
      input.min = String(campo.min ?? 0);
      input.max = String(campo.max ?? 1_000_000);
      input.step = campo.tipo === "decimal" ? "0.01" : "1";
    } else input.maxLength = campo.tipo === "cep" ? 9 : (campo.max ?? 255);
    return input;
  }

  private ler(entradas: Map<string, Entrada>): Dados {
    const dados: Dados = {};
    for (const campo of this.meta.campos) {
      const entrada = entradas.get(campo.nome)!;
      dados[campo.nome] = campo.tipo === "booleano" ? (entrada as HTMLInputElement).checked : entrada.value;
    }
    return dados;
  }
}
