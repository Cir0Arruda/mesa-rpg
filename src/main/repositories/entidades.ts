// Uma classe por entidade. "escopo" é a regra de dono usada em toda leitura e escrita.
import type { Campo, Dados } from "../../shared/tipos";
import { NtfyCliente } from "../api/clientes";
import { AppError } from "../security/AppError";
import { Repositorio } from "./Repositorio";

const MINHAS_CAMPANHAS = "SELECT id FROM campanhas WHERE usuario_id = ?";
const MINHAS_PARTICIPACOES =
  "SELECT cj.id FROM campanha_jogadores cj JOIN campanhas c ON c.id = cj.campanha_id WHERE c.usuario_id = ?";
const MEUS_PERSONAGENS =
  "SELECT p.id FROM personagens p JOIN campanha_jogadores cj ON cj.id = p.campanha_jogador_id " +
  "JOIN campanhas c ON c.id = cj.campanha_id WHERE c.usuario_id = ?";
const MINHAS_SESSOES = "SELECT s.id FROM sessoes s JOIN campanhas c ON c.id = s.campanha_id WHERE c.usuario_id = ?";

const atributo = (nome: string, rotulo: string): Campo => ({ nome, rotulo, tipo: "inteiro", min: 1, max: 30, padrao: 10 });
const ATRIBUTOS: Campo[] = [
  atributo("forca", "Força"),
  atributo("destreza", "Destreza"),
  atributo("constituicao", "Constituição"),
  atributo("inteligencia", "Inteligência"),
  atributo("sabedoria", "Sabedoria"),
  atributo("carisma", "Carisma"),
];

export class CampanhaRepositorio extends Repositorio {
  readonly tabela = "campanhas";
  readonly campos: Campo[] = [
    { nome: "nome", rotulo: "Nome", tipo: "texto", obrigatorio: true, max: 100, naTabela: true },
    { nome: "descricao", rotulo: "Descrição", tipo: "textoLongo", max: 5000 },
    { nome: "status", rotulo: "Status", tipo: "opcao", opcoes: ["ativa", "pausada", "encerrada"], obrigatorio: true, padrao: "ativa", naTabela: true },
  ];
  protected readonly rotuloSql = "t.nome";
  protected readonly escopo = "t.usuario_id = ?";
  protected colunasDoDono(usuarioId: number): Dados {
    return { usuario_id: usuarioId };
  }
}

export class JogadorRepositorio extends Repositorio {
  readonly tabela = "jogadores";
  readonly campos: Campo[] = [
    { nome: "nome", rotulo: "Nome", tipo: "texto", obrigatorio: true, max: 80, naTabela: true },
    { nome: "telefone", rotulo: "Telefone", tipo: "texto", max: 20, naTabela: true },
    { nome: "telegram_chat_id", rotulo: "Chat ID do Telegram", tipo: "texto", max: 20, naTabela: true },
    { nome: "ntfy_topico", rotulo: "Tópico do ntfy", tipo: "texto", max: 40 },
    { nome: "aceita_mensagens", rotulo: "Aceita receber lembretes", tipo: "booleano", naTabela: true },
    { nome: "cep", rotulo: "CEP", tipo: "cep" },
    { nome: "endereco", rotulo: "Endereço", tipo: "texto", max: 200 },
  ];
  protected readonly rotuloSql = "t.nome";
  protected readonly escopo = "t.usuario_id = ?";
  protected colunasDoDono(usuarioId: number): Dados {
    return { usuario_id: usuarioId };
  }
  protected async preparar(_usuarioId: number, dados: Dados): Promise<Dados> {
    const chat = dados.telegram_chat_id;
    if (chat && !/^-?\d{1,19}$/.test(String(chat))) throw new AppError("O Chat ID do Telegram tem só números.");
    const topico = dados.ntfy_topico;
    if (topico && !NtfyCliente.topicoValido(String(topico))) throw new AppError("Use o botão Gerar tópico ntfy.");
    return dados;
  }
}

export class ParticipacaoRepositorio extends Repositorio {
  readonly tabela = "campanha_jogadores";
  readonly campos: Campo[] = [
    { nome: "campanha_id", rotulo: "Campanha", tipo: "referencia", referencia: "campanhas", obrigatorio: true, naTabela: true },
    { nome: "jogador_id", rotulo: "Jogador", tipo: "referencia", referencia: "jogadores", obrigatorio: true, naTabela: true },
    { nome: "ativo", rotulo: "Ativo", tipo: "booleano", padrao: true, naTabela: true },
  ];
  protected readonly rotuloSql =
    "CONCAT((SELECT nome FROM jogadores WHERE id = t.jogador_id), ' @ ', (SELECT nome FROM campanhas WHERE id = t.campanha_id))";
  protected readonly escopo = `t.campanha_id IN (${MINHAS_CAMPANHAS})`;
}

export class PersonagemRepositorio extends Repositorio {
  readonly tabela = "personagens";
  readonly campos: Campo[] = [
    { nome: "campanha_jogador_id", rotulo: "Jogador @ Campanha", tipo: "referencia", referencia: "campanha_jogadores", obrigatorio: true, naTabela: true },
    { nome: "nome", rotulo: "Nome", tipo: "texto", obrigatorio: true, max: 80, naTabela: true },
    { nome: "raca", rotulo: "Raça", tipo: "texto", obrigatorio: true, max: 40, naTabela: true },
    { nome: "classe", rotulo: "Classe", tipo: "texto", obrigatorio: true, max: 40, naTabela: true },
    { nome: "nivel", rotulo: "Nível", tipo: "inteiro", min: 1, max: 20, padrao: 1, naTabela: true },
    { nome: "xp", rotulo: "XP", tipo: "inteiro", max: 10_000_000, padrao: 0, naTabela: true },
    ...ATRIBUTOS,
    { nome: "pv_atual", rotulo: "PV atual", tipo: "inteiro", max: 9999, padrao: 10, naTabela: true },
    { nome: "pv_maximo", rotulo: "PV máximo", tipo: "inteiro", min: 1, max: 9999, padrao: 10, naTabela: true },
    { nome: "avatar_semente", rotulo: "Semente do retrato", tipo: "texto", max: 60 },
  ];
  protected readonly rotuloSql = "t.nome";
  protected readonly escopo = `t.campanha_jogador_id IN (${MINHAS_PARTICIPACOES})`;
  protected readonly buscaExtra = [
    "(SELECT CONCAT(j.nome, ' ', c.nome) FROM campanha_jogadores cj JOIN jogadores j ON j.id = cj.jogador_id " +
      "JOIN campanhas c ON c.id = cj.campanha_id WHERE cj.id = t.campanha_jogador_id)",
  ];
  protected async preparar(_usuarioId: number, dados: Dados): Promise<Dados> {
    if (Number(dados.pv_atual) > Number(dados.pv_maximo)) throw new AppError("PV atual não pode passar do máximo.");
    return dados;
  }
}

export class ItemRepositorio extends Repositorio {
  readonly tabela = "itens";
  readonly campos: Campo[] = [
    { nome: "personagem_id", rotulo: "Personagem", tipo: "referencia", referencia: "personagens", obrigatorio: true, naTabela: true },
    { nome: "nome", rotulo: "Item", tipo: "texto", obrigatorio: true, max: 80, naTabela: true },
    { nome: "quantidade", rotulo: "Quantidade", tipo: "inteiro", min: 1, max: 9999, padrao: 1, naTabela: true },
    { nome: "peso", rotulo: "Peso (kg)", tipo: "decimal", max: 99999, padrao: 0, naTabela: true },
    { nome: "descricao", rotulo: "Descrição", tipo: "textoLongo", max: 2000 },
  ];
  protected readonly rotuloSql = "t.nome";
  protected readonly escopo = `t.personagem_id IN (${MEUS_PERSONAGENS})`;
  protected readonly buscaExtra = ["(SELECT nome FROM personagens WHERE id = t.personagem_id)"];
}

export class SessaoRepositorio extends Repositorio {
  readonly tabela = "sessoes";
  readonly campos: Campo[] = [
    { nome: "campanha_id", rotulo: "Campanha", tipo: "referencia", referencia: "campanhas", obrigatorio: true, naTabela: true },
    { nome: "titulo", rotulo: "Título", tipo: "texto", obrigatorio: true, max: 100, naTabela: true },
    { nome: "data_hora", rotulo: "Data e hora", tipo: "dataHora", obrigatorio: true, naTabela: true },
    { nome: "cep", rotulo: "CEP do local", tipo: "cep" },
    { nome: "local_endereco", rotulo: "Local", tipo: "texto", max: 200 },
    { nome: "resumo", rotulo: "Resumo do que aconteceu", tipo: "textoLongo", max: 10000 },
    { nome: "xp_grupo", rotulo: "XP do grupo", tipo: "inteiro", max: 10_000_000, padrao: 0, naTabela: true },
    { nome: "status", rotulo: "Status", tipo: "opcao", opcoes: ["agendada", "realizada", "cancelada"], obrigatorio: true, padrao: "agendada", naTabela: true },
  ];
  protected readonly rotuloSql = "CONCAT(t.titulo, ' (', DATE_FORMAT(t.data_hora, '%d/%m/%Y'), ')')";
  protected readonly escopo = `t.campanha_id IN (${MINHAS_CAMPANHAS})`;
  protected readonly buscaExtra = ["(SELECT nome FROM campanhas WHERE id = t.campanha_id)"];
  protected colunasSelect(): string {
    // Somente leitura: muda apenas pela ação "Distribuir XP".
    return `${super.colunasSelect()}, t.xp_distribuido`;
  }
}

export class CriaturaRepositorio extends Repositorio {
  readonly tabela = "criaturas";
  readonly campos: Campo[] = [
    { nome: "nome", rotulo: "Nome", tipo: "texto", obrigatorio: true, max: 80, naTabela: true },
    { nome: "tipo", rotulo: "Tipo", tipo: "opcao", opcoes: ["monstro", "npc"], obrigatorio: true, padrao: "monstro", naTabela: true },
    { nome: "classe_armadura", rotulo: "Classe de armadura", tipo: "inteiro", min: 1, max: 40, padrao: 10, naTabela: true },
    { nome: "pontos_vida", rotulo: "Pontos de vida", tipo: "inteiro", min: 1, max: 9999, padrao: 1, naTabela: true },
    ...ATRIBUTOS,
    { nome: "desafio", rotulo: "Nível de desafio", tipo: "texto", max: 10, naTabela: true },
    { nome: "acoes", rotulo: "Ações de combate", tipo: "textoLongo", max: 10000 },
  ];
  protected readonly rotuloSql = "t.nome";
  protected readonly escopo = "t.usuario_id = ?";
  protected colunasDoDono(usuarioId: number): Dados {
    return { usuario_id: usuarioId };
  }
}

export class EncontroRepositorio extends Repositorio {
  readonly tabela = "sessao_criaturas";
  readonly campos: Campo[] = [
    { nome: "sessao_id", rotulo: "Sessão", tipo: "referencia", referencia: "sessoes", obrigatorio: true, naTabela: true },
    { nome: "criatura_id", rotulo: "Criatura", tipo: "referencia", referencia: "criaturas", obrigatorio: true, naTabela: true },
    { nome: "quantidade", rotulo: "Quantidade", tipo: "inteiro", min: 1, max: 99, padrao: 1, naTabela: true },
  ];
  protected readonly rotuloSql =
    "CONCAT((SELECT nome FROM criaturas WHERE id = t.criatura_id), ' em ', (SELECT titulo FROM sessoes WHERE id = t.sessao_id))";
  protected readonly escopo = `t.sessao_id IN (${MINHAS_SESSOES})`;
}

export class LembreteRepositorio extends Repositorio {
  readonly tabela = "lembretes";
  readonly campos: Campo[] = [
    { nome: "sessao_id", rotulo: "Sessão", tipo: "referencia", referencia: "sessoes", obrigatorio: true, naTabela: true },
    { nome: "jogador_id", rotulo: "Jogador", tipo: "referencia", referencia: "jogadores", obrigatorio: true, naTabela: true },
    { nome: "mensagem", rotulo: "Mensagem", tipo: "textoLongo", obrigatorio: true, max: 500 },
    { nome: "enviar_em", rotulo: "Enviar em", tipo: "dataHora", obrigatorio: true, naTabela: true },
    { nome: "status", rotulo: "Status", tipo: "opcao", opcoes: ["pendente", "enviado", "falhou", "cancelado"], obrigatorio: true, padrao: "pendente", naTabela: true },
  ];
  protected readonly rotuloSql = "t.mensagem";
  protected readonly escopo = `t.sessao_id IN (${MINHAS_SESSOES})`;
  protected readonly buscaExtra = ["(SELECT nome FROM jogadores WHERE id = t.jogador_id)"];
  /** "detalhe" explica por que um aviso ainda não saiu. */
  protected colunasSelect(): string {
    return (
      `${super.colunasSelect()}, CASE WHEN t.status IN ('enviado','cancelado') THEN t.detalhe ` +
      "WHEN (SELECT aceita_mensagens FROM jogadores WHERE id = t.jogador_id) = FALSE THEN 'Jogador não autorizou mensagens' " +
      "WHEN (SELECT COALESCE(ntfy_topico, telegram_chat_id) FROM jogadores WHERE id = t.jogador_id) IS NULL " +
      "THEN 'Jogador sem tópico ntfy ou Chat ID' " +
      "WHEN (SELECT status FROM sessoes WHERE id = t.sessao_id) <> 'agendada' THEN 'Sessão não está agendada' " +
      "WHEN (SELECT data_hora FROM sessoes WHERE id = t.sessao_id) < NOW() THEN 'A data da sessão já passou' " +
      "WHEN NOT EXISTS (SELECT 1 FROM sessoes s JOIN campanha_jogadores cj ON cj.campanha_id = s.campanha_id " +
      "WHERE s.id = t.sessao_id AND cj.jogador_id = t.jogador_id AND cj.ativo = TRUE) THEN 'Jogador fora da campanha' " +
      "ELSE t.detalhe END AS detalhe"
    );
  }
  /** O jogador precisa participar da campanha daquela sessão. */
  protected async preparar(_usuarioId: number, dados: Dados, id?: number): Promise<Dados> {
    const repetido = await this.db.consultar("SELECT 1 AS ok FROM lembretes WHERE sessao_id = ? AND jogador_id = ? AND id <> ?", [
      dados.sessao_id!,
      dados.jogador_id!,
      id ?? 0,
    ]);
    if (repetido.length > 0) {
      throw new AppError("Esse jogador já tem um aviso para essa sessão (criado automaticamente). Edite o existente.");
    }
    const linhas = await this.db.consultar(
      "SELECT 1 AS ok FROM sessoes s JOIN campanha_jogadores cj ON cj.campanha_id = s.campanha_id " +
        "WHERE s.id = ? AND cj.jogador_id = ?",
      [dados.sessao_id!, dados.jogador_id!],
    );
    if (linhas.length === 0) throw new AppError("Esse jogador não participa da campanha da sessão.");
    return dados;
  }
}
