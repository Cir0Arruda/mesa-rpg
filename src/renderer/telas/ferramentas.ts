// Painel, grimório, tradutor, dados e iniciativa.
import type { Magia, Monstro } from "../../shared/tipos";
import { Dom } from "../ui/Dom.js";
import { Icones } from "../ui/Icones.js";
import { Tela } from "./Tela.js";

/** Rolagem com gerador seguro do navegador. */
export function rolar(faces: number): number {
  const numero = new Uint32Array(1);
  const limite = Math.floor(0x1_0000_0000 / faces) * faces;
  do crypto.getRandomValues(numero);
  while (numero[0]! >= limite); // descarta para não favorecer faces baixas
  return (numero[0]! % faces) + 1;
}

export class TelaPainel extends Tela {
  readonly titulo = "Taverna";

  async desenhar(area: HTMLElement): Promise<void> {
    const r = await Dom.abrir(window.mesa.jogo.painel());
    const cartao = (rotulo: string, n: number) => Dom.el("div", { className: "caixa" }, Dom.el("h3", {}, rotulo), Dom.el("p", { className: "numero" }, n));
    area.replaceChildren(
      Dom.el("div", { className: "grade" }, cartao("Campanhas", r.campanhas), cartao("Personagens", r.personagens), cartao("Criaturas", r.criaturas), cartao("Avisos pendentes", r.lembretesPendentes)),
      Dom.el(
        "div",
        { className: "caixa" },
        Dom.el("h2", {}, "Próximas sessões"),
        ...(r.proximasSessoes.length
          ? r.proximasSessoes.map((s) => Dom.el("p", {}, `${Dom.dataBr(s.data_hora)} - ${s.titulo} (${s.campanha})`))
          : [Dom.el("p", { className: "fraco" }, "Nenhuma sessão agendada.")]),
      ),
    );
  }
}

export class TelaGrimorio extends Tela {
  readonly titulo = "Grimório";

  desenhar(area: HTMLElement): void {
    const nome = Dom.el("input", { placeholder: "Nome em inglês (Enter busca magia)", maxLength: 60 });
    const resultados = Dom.el("div", { className: "grade" });
    const buscar = async <T>(chamada: () => Promise<T[]>, cartao: (item: T) => HTMLElement) => {
      resultados.replaceChildren(Dom.el("p", {}, "Consultando os pergaminhos..."));
      try {
        const itens = await chamada();
        resultados.replaceChildren(...(itens.length ? itens.map(cartao) : [Dom.el("p", {}, "Nada encontrado.")]));
      } catch (erro) {
        resultados.replaceChildren();
        throw erro;
      }
    };
    nome.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      buscar(() => Dom.abrir(window.mesa.externo.buscarMagias(nome.value)), (m) => this.magia(m)).catch(Dom.erro);
    });
    area.replaceChildren(
      Dom.el(
        "div",
        { className: "barra" },
        nome,
        Dom.botao("Magia", () => buscar(() => Dom.abrir(window.mesa.externo.buscarMagias(nome.value)), (m) => this.magia(m))),
        Dom.botao("Monstro", () => buscar(() => Dom.abrir(window.mesa.externo.buscarMonstros(nome.value)), (m) => this.monstro(m))),
      ),
      resultados,
    );
  }

  private traducao(texto: string): HTMLElement[] {
    const destino = Dom.el("p", { className: "pre" });
    const botao = Dom.botao("Traduzir", async () => {
      destino.textContent = await Dom.abrir(window.mesa.externo.traduzir(texto.slice(0, 5000), "en-pt"));
    }, "neutro");
    return [botao, destino];
  }

  private magia(m: Magia): HTMLElement {
    return Dom.el(
      "div",
      { className: "caixa cartao" },
      Dom.el("h2", {}, m.nome),
      Dom.el("p", { className: "fraco" }, `${m.nivel} - ${m.escola} - ${m.fonte}`),
      Dom.el("p", {}, `Tempo: ${m.tempo} | Alcance: ${m.alcance}`),
      Dom.el("p", {}, `Componentes: ${m.componentes} | Duração: ${m.duracao}`),
      Dom.el("p", { className: "pre" }, m.descricao),
      ...this.traducao(m.descricao),
    );
  }

  private monstro(m: Monstro): HTMLElement {
    const importar = Dom.botao("Salvar no bestiário", async () => {
      const { fonte: _fonte, ...ficha } = m;
      const existentes = await Dom.abrir(window.mesa.crud.listar("criaturas", m.nome));
      if (existentes.some((c) => c.nome === m.nome)) throw new Error(`${m.nome} já está no bestiário.`);
      await Dom.abrir(window.mesa.crud.criar("criaturas", { ...ficha, tipo: "monstro" }));
      Dom.aviso(`${m.nome} entrou no bestiário.`);
    }, "verde");
    return Dom.el(
      "div",
      { className: "caixa cartao" },
      Dom.el("h2", {}, m.nome),
      Dom.el("p", { className: "fraco" }, `Desafio ${m.desafio} - ${m.fonte}`),
      Dom.el("p", {}, `CA ${m.classe_armadura} | PV ${m.pontos_vida}`),
      Dom.el("p", {}, `FOR ${m.forca} DES ${m.destreza} CON ${m.constituicao} INT ${m.inteligencia} SAB ${m.sabedoria} CAR ${m.carisma}`),
      Dom.el("p", { className: "pre" }, m.acoes),
      importar,
      ...this.traducao(m.acoes || m.nome),
    );
  }
}

export class TelaTradutor extends Tela {
  readonly titulo = "Tradutor";

  desenhar(area: HTMLElement): void {
    const origem = Dom.el("textarea", { maxLength: 5000, placeholder: "Cole o texto aqui" });
    const saida = Dom.el("p", { className: "pre" });
    const sentido = Dom.el("select", {}, Dom.el("option", { value: "en-pt" }, "Inglês para português"), Dom.el("option", { value: "pt-en" }, "Português para inglês"));
    area.replaceChildren(
      Dom.el(
        "div",
        { className: "caixa cartao" },
        Dom.el("p", { className: "fraco" }, "O texto é enviado a um serviço externo (MyMemory). Não cole dados pessoais."),
        sentido,
        origem,
        Dom.botao("Traduzir", async () => {
          saida.textContent = await Dom.abrir(window.mesa.externo.traduzir(origem.value, sentido.value as "en-pt" | "pt-en"));
        }),
        saida,
      ),
    );
  }
}

interface Combatente {
  nome: string;
  destreza: number;
}

export class TelaCombate extends Tela {
  readonly titulo = "Dados e combate";

  async desenhar(area: HTMLElement): Promise<void> {
    const resultado = Dom.el("p", { className: "dado" }, "-");
    const dados = [4, 6, 8, 10, 12, 20, 100].map((faces) => Dom.botao(`d${faces}`, () => (resultado.textContent = String(rolar(faces)))));

    const sessoes = await Dom.abrir(window.mesa.crud.opcoes("sessoes"));
    const escolha = Dom.el("select", {}, ...sessoes.map((s) => Dom.el("option", { value: String(s.id) }, s.rotulo)));
    const ordem = Dom.el("div", {});

    area.replaceChildren(
      Dom.el("div", { className: "caixa cartao" }, Icones.criar("d20", "icone grande"), Dom.el("div", { className: "barra" }, ...dados), resultado),
      Dom.el(
        "div",
        { className: "caixa cartao" },
        Dom.el("h2", {}, "Ordem de iniciativa"),
        Dom.el("div", { className: "barra" }, escolha, Dom.botao("Rolar iniciativa", () => this.iniciativa(Number(escolha.value), ordem), "verde")),
        ordem,
      ),
    );
  }

  private async iniciativa(sessaoId: number, destino: HTMLElement): Promise<void> {
    if (!sessaoId) throw new Error("Cadastre uma sessão primeiro.");
    const combatentes = await this.combatentes(sessaoId);
    const ordem = combatentes
      .map((c) => ({ nome: c.nome, total: rolar(20) + Math.floor((c.destreza - 10) / 2) }))
      .sort((a, b) => b.total - a.total);
    destino.replaceChildren(
      ...(ordem.length ? ordem.map((c, i) => Dom.el("p", {}, `${i + 1}. ${c.nome}: ${c.total}`)) : [Dom.el("p", {}, "Sem personagens nem criaturas nesta sessão.")]),
    );
  }

  /** Personagens ativos da campanha e criaturas do encontro. */
  private async combatentes(sessaoId: number): Promise<Combatente[]> {
    const listar = (e: "sessoes" | "sessao_criaturas" | "criaturas" | "campanha_jogadores" | "personagens") =>
      Dom.abrir(window.mesa.crud.listar(e, ""));
    const [sessoes, encontros, criaturas, participacoes, personagens] = await Promise.all([
      listar("sessoes"), listar("sessao_criaturas"), listar("criaturas"), listar("campanha_jogadores"), listar("personagens"),
    ]);
    const sessao = sessoes.find((s) => s.id === sessaoId);
    const ativos = new Set(participacoes.filter((p) => p.campanha_id === sessao?.campanha_id && p.ativo).map((p) => p.id));
    const lista: Combatente[] = personagens
      .filter((p) => ativos.has(Number(p.campanha_jogador_id)))
      .map((p) => ({ nome: String(p.nome), destreza: Number(p.destreza) }));
    for (const encontro of encontros.filter((e) => e.sessao_id === sessaoId)) {
      const c = criaturas.find((x) => x.id === encontro.criatura_id);
      if (!c) continue;
      for (let i = 1; i <= Number(encontro.quantidade); i++) lista.push({ nome: `${c.nome} ${i}`, destreza: Number(c.destreza) });
    }
    return lista;
  }
}
