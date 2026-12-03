// Integrações HTTP do sistema.
import type { ContatoTelegram, Endereco, Magia, Monstro } from "../../shared/tipos";
import { AppError } from "../security/AppError";
import { HttpCliente, Transporte } from "./HttpCliente";

/** API 1: regras de D&D (magias e monstros). */
export class Open5eCliente extends HttpCliente {
  protected readonly base = "https://api.open5e.com/v1";
  protected readonly servico = "a base de regras (Open5e)";

  async magias(nome: string): Promise<Magia[]> {
    return (await this.porNome("/spells/", nome)).map((m) => ({
      nome: this.texto(m.name, 80),
      nivel: this.texto(m.level, 30),
      escola: this.texto(m.school, 30),
      tempo: this.texto(m.casting_time, 60),
      alcance: this.texto(m.range, 60),
      componentes: this.texto(m.components, 30),
      duracao: this.texto(m.duration, 60),
      descricao: this.texto(m.desc),
      fonte: this.texto(m.document__title, 60),
    }));
  }

  async monstros(nome: string): Promise<Monstro[]> {
    return (await this.porNome("/monsters/", nome)).map((m) => ({
      nome: this.texto(m.name, 80),
      classe_armadura: this.numero(m.armor_class, 10, 1, 40),
      pontos_vida: this.numero(m.hit_points, 1, 1, 9999),
      forca: this.numero(m.strength, 10, 1, 30),
      destreza: this.numero(m.dexterity, 10, 1, 30),
      constituicao: this.numero(m.constitution, 10, 1, 30),
      inteligencia: this.numero(m.intelligence, 10, 1, 30),
      sabedoria: this.numero(m.wisdom, 10, 1, 30),
      carisma: this.numero(m.charisma, 10, 1, 30),
      desafio: this.texto(m.challenge_rating, 10),
      acoes: this.lista(m.actions)
        .map((a) => `${this.texto(a.name, 80)}: ${this.texto(a.desc, 1000)}`)
        .join("\n")
        .replace(/_/g, "") // algumas fontes marcam itálico com "_"
        .slice(0, 5000),
      fonte: this.texto(m.document__title, 60),
    }));
  }

  /** Nome exato primeiro: a API devolve em ordem alfabética. */
  private async porNome(caminho: string, nome: string): Promise<Record<string, unknown>[]> {
    const resposta = this.objeto(await this.pedir(caminho, { params: { name__icontains: nome, limit: 100 } }));
    const alvo = nome.toLowerCase();
    const exato = (r: Record<string, unknown>) => (String(r.name).toLowerCase() === alvo ? 0 : 1);
    return this.lista(resposta.results)
      .sort((a, b) => exato(a) - exato(b))
      .slice(0, 30);
  }
}

/** API 2: tradução. O serviço limita cada pedido, então o texto é dividido. */
export class TradutorCliente extends HttpCliente {
  protected readonly base = "https://api.mymemory.translated.net";
  protected readonly servico = "o tradutor (MyMemory)";

  async traduzir(texto: string, sentido: "en-pt" | "pt-en"): Promise<string> {
    const par = sentido === "en-pt" ? "en|pt-br" : "pt-br|en";
    const linhas: string[] = [];
    // Linha por linha, para não juntar parágrafos e ações de monstros.
    for (const linha of TradutorCliente.unirFrases(texto)) {
      const partes: string[] = [];
      for (const trecho of TradutorCliente.dividir(linha)) {
        const resposta = this.objeto(await this.pedir("/get", { params: { q: trecho, langpair: par } }));
        if (Number(resposta.responseStatus) !== 200) throw new AppError("O tradutor recusou o pedido (limite diário?).");
        partes.push(this.texto(this.objeto(resposta.responseData).translatedText, 2000));
      }
      linhas.push(partes.join(" "));
    }
    return linhas.join("\n");
  }

  /** Une uma linha à seguinte quando a frase não terminou. */
  static unirFrases(texto: string): string[] {
    const linhas: string[] = [];
    for (const linha of texto.split("\n").map((l) => l.trim())) {
      const anterior = linhas[linhas.length - 1];
      if (linha && anterior && !/[.!?:]$/.test(anterior)) linhas[linhas.length - 1] = `${anterior} ${linha}`;
      else linhas.push(linha);
    }
    return linhas;
  }

  /** Corta em espaços, respeitando o máximo de bytes por pedido. */
  static dividir(texto: string, maxBytes = 450): string[] {
    const partes: string[] = [];
    let atual = "";
    for (const palavra of texto.split(/\s+/).filter(Boolean)) {
      const candidato = atual ? `${atual} ${palavra}` : palavra;
      if (Buffer.byteLength(candidato) > maxBytes && atual) {
        partes.push(atual);
        atual = palavra;
      } else atual = candidato;
    }
    if (atual) partes.push(atual);
    return partes;
  }
}

/** API 3: envio de mensagens. */
export class TelegramCliente extends HttpCliente {
  protected readonly base = "https://api.telegram.org";
  protected readonly servico = "o Telegram";

  constructor(private readonly token: string, transporte?: Transporte) {
    super(transporte);
  }

  get configurado(): boolean {
    return /^\d+:[\w-]+$/.test(this.token);
  }

  async enviar(chatId: string, mensagem: string): Promise<void> {
    // Sem parse_mode: a mensagem vai como texto puro.
    const url = this.metodo("sendMessage");
    const falha = "O Telegram não enviou. Confira o token, o Chat ID, se o jogador mandou /start ao bot e a internet.";
    const resposta = this.objeto(
      await this.pedir(url, { corpo: { chat_id: chatId, text: mensagem } }).catch(() => {
        throw new AppError(falha);
      }),
    );
    if (resposta.ok !== true) throw new AppError(falha);
  }

  /** Confere se o token pertence a um bot ativo sem enviar mensagem. */
  async verificarBot(): Promise<void> {
    const resposta = this.objeto(await this.pedir(this.metodo("getMe")));
    if (resposta.ok !== true || this.objeto(resposta.result).is_bot !== true) {
      throw new AppError("O Telegram não confirmou o bot.");
    }
  }

  /** Quem mandou mensagem ao bot recentemente (para descobrir o Chat ID). */
  async contatos(): Promise<ContatoTelegram[]> {
    const resposta = this.objeto(await this.pedir(this.metodo("getUpdates")));
    if (resposta.ok !== true || !Array.isArray(resposta.result)) {
      throw new AppError("O Telegram não retornou os contatos do bot.");
    }
    const vistos = new Map<string, string>();
    for (const update of this.lista(resposta.result)) {
      const chat = this.objeto(this.objeto(update.message).chat);
      const chatId = this.texto(chat.id, 20);
      if (chatId) vistos.set(chatId, this.texto(chat.first_name ?? chat.title, 80));
    }
    return [...vistos].map(([chatId, nome]) => ({ chatId, nome }));
  }

  private metodo(nome: string): string {
    if (!this.configurado) throw new AppError("Configure TELEGRAM_BOT_TOKEN no arquivo .env.");
    return `/bot${this.token}/${nome}`;
  }
}

/** API de lembretes sem conta de bot. Cada jogador se inscreve no seu próprio tópico. */
export class NtfyCliente extends HttpCliente {
  protected readonly base = "https://ntfy.sh";
  protected readonly servico = "o serviço de lembretes (ntfy)";

  static topicoValido(topico: string): boolean {
    return /^rpg-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(topico);
  }

  async enviar(topico: string, dataSessao: string): Promise<void> {
    if (!NtfyCliente.topicoValido(topico)) throw new AppError("Gere um tópico ntfy no cadastro do jogador.");
    // O servidor público recebe somente a data da sessão e o tópico aleatório.
    const resposta = this.objeto(await this.pedir("/", {
      corpo: { topic: topico, title: "Mesa de RPG", message: `Lembrete de sessão de RPG em ${dataSessao}.` },
    }));
    if (resposta.event !== "message" || resposta.topic !== topico || typeof resposta.id !== "string" || !resposta.id) {
      throw new AppError("O ntfy não confirmou o envio.");
    }
  }
}

/** API 4: endereço a partir do CEP. */
export class ViaCepCliente extends HttpCliente {
  protected readonly base = "https://viacep.com.br/ws";
  protected readonly servico = "o ViaCEP";

  async buscar(cep: string): Promise<Endereco> {
    const digitos = cep.replace(/\D/g, "");
    if (digitos.length !== 8) throw new AppError("O CEP tem 8 dígitos.");
    const r = this.objeto(await this.pedir(`/${digitos}/json/`));
    if (r.erro) throw new AppError("CEP não encontrado.");
    const partes = [r.logradouro, r.bairro, r.localidade, r.uf].map((p) => this.texto(p, 80)).filter(Boolean);
    return { cep: digitos, endereco: partes.join(", ") };
  }
}

/** API 5: retrato pixel-art do personagem. */
export class RetratoCliente extends HttpCliente {
  protected readonly base = "https://api.dicebear.com/9.x";
  protected readonly servico = "o gerador de retratos (DiceBear)";

  /** Devolve data: URL, assim a tela não precisa acessar a internet (CSP restrita). */
  async gerar(semente: string): Promise<string> {
    const dados = await this.pedir("/pixel-art/png", { params: { seed: semente, size: 128 }, binario: true });
    const bytes = Buffer.from(dados as ArrayBuffer);
    if (bytes.subarray(0, 4).toString("hex") !== "89504e47") throw new AppError("Retrato inválido.");
    return `data:image/png;base64,${bytes.toString("base64")}`;
  }
}
