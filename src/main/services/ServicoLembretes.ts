import { NtfyCliente, type TelegramCliente } from "../api/clientes";
import type { Executor, Parametro } from "../database/Banco";
import { AppError } from "../security/AppError";

interface Envio {
  id: number;
  mensagem: string;
  telegram_chat_id: string | null;
  ntfy_topico: string | null;
  data_sessao: string;
  aceita_mensagens: number;
}

/** Cria o lembrete de um dia antes e envia pelo ntfy ou pelo Telegram. */
export class ServicoLembretes {
  private static readonly MENSAGEM =
    "CONCAT('Lembrete: a sessão \"', s.titulo, '\" é em ', DATE_FORMAT(s.data_hora, '%d/%m/%Y às %H:%i'), '.')";
  private static readonly ESPERA_APOS_FALHA = 10 * 60_000;
  private static readonly MAX_TENTATIVAS = 3;
  private readonly falhas = new Map<number, { vezes: number; quando: number }>();
  private enviando = false;

  constructor(
    private readonly db: Executor,
    private readonly telegram: TelegramCliente,
    private readonly agora: () => Date = () => new Date(),
    private readonly ntfy: NtfyCliente = new NtfyCliente(),
  ) {}

  /** Chamado quando uma sessão ou participação é salva. */
  async sincronizarSessao(sessaoId: number): Promise<void> {
    await this.criarFaltantes("s.id = ?", sessaoId);
    // Sessão remarcada: o aviso automático volta a ficar pendente. Título novo só atualiza os não enviados.
    // Mensagens escritas à mão e lembretes cancelados não são alterados.
    const texto = ServicoLembretes.MENSAGEM;
    await this.db.executar(
      "UPDATE lembretes l JOIN sessoes s ON s.id = l.sessao_id " +
        `SET l.enviar_em = DATE_SUB(s.data_hora, INTERVAL 1 DAY), l.status = 'pendente', l.detalhe = NULL, l.mensagem = ${texto} ` +
        "WHERE s.id = ? AND l.status <> 'cancelado' AND l.mensagem LIKE 'Lembrete: a sessão %' " +
        "AND (INSTR(l.mensagem, DATE_FORMAT(s.data_hora, '%d/%m/%Y às %H:%i')) = 0 " +
        // Só o título mudou: reescreve apenas o texto que ainda tem o formato automático exato.
        "OR (l.status <> 'enviado' " +
        "AND l.mensagem LIKE CONCAT('Lembrete: a sessão \"%\" é em ', DATE_FORMAT(s.data_hora, '%d/%m/%Y às %H:%i'), '.') " +
        "AND INSTR(l.mensagem, CONCAT('\"', s.titulo, '\"')) = 0))",
      [sessaoId],
    );
  }

  async sincronizarParticipacao(participacaoId: number): Promise<void> {
    await this.criarFaltantes("cj.id = ?", participacaoId);
  }

  private async criarFaltantes(filtro: "s.id = ?" | "cj.id = ?", valor: number): Promise<void> {
    const parametros: Parametro[] = [valor, ServicoLembretes.formatar(this.agora())];
    await this.db.executar(
      "INSERT IGNORE INTO lembretes (sessao_id, jogador_id, mensagem, enviar_em) " +
        `SELECT s.id, cj.jogador_id, ${ServicoLembretes.MENSAGEM}, ` +
        "DATE_SUB(s.data_hora, INTERVAL 1 DAY) " +
        "FROM sessoes s JOIN campanha_jogadores cj ON cj.campanha_id = s.campanha_id AND cj.ativo = TRUE " +
        `WHERE ${filtro} AND s.status = 'agendada' AND s.data_hora > ?`,
      parametros,
    );
  }

  /** Rodado pelo agendador: envia o que venceu, se a sessão ainda não passou. */
  async processarPendentes(): Promise<number> {
    if (this.enviando) return 0;
    this.enviando = true;
    try {
      const agora = ServicoLembretes.formatar(this.agora());
      const pendentes = await this.db.consultar<Envio>(
        `${ServicoLembretes.SELECT} WHERE l.status IN ('pendente','falhou') AND l.enviar_em <= ? ` +
          "AND s.data_hora > ? AND s.status = 'agendada' AND j.aceita_mensagens = TRUE " +
          "AND (j.ntfy_topico IS NOT NULL OR (? = 1 AND j.telegram_chat_id IS NOT NULL)) " +
          `AND ${ServicoLembretes.PARTICIPA}`,
        [agora, agora, this.telegram.configurado ? 1 : 0],
      );
      let enviados = 0;
      for (const envio of pendentes) {
        // Envio que falhou é repetido após um intervalo, com limite (evita mensagem repetida sem fim).
        const falha = this.falhas.get(envio.id);
        if (falha && (falha.vezes >= ServicoLembretes.MAX_TENTATIVAS || this.agora().getTime() - falha.quando < ServicoLembretes.ESPERA_APOS_FALHA)) {
          continue;
        }
        try {
          await this.enviar(envio);
          this.falhas.delete(envio.id);
          enviados++;
        } catch {
          // O erro já foi gravado no lembrete; os outros continuam.
          this.falhas.set(envio.id, { vezes: (falha?.vezes ?? 0) + 1, quando: this.agora().getTime() });
        }
      }
      return enviados;
    } finally {
      this.enviando = false;
    }
  }

  /** Envio manual (botão na tela). O dono já foi conferido por quem chama. */
  async enviarAgora(lembreteId: number): Promise<string> {
    const [envio] = await this.db.consultar<Envio>(
      `${ServicoLembretes.SELECT} WHERE l.id = ? AND l.status <> 'cancelado' AND s.status = 'agendada' ` +
        `AND s.data_hora > ? AND ${ServicoLembretes.PARTICIPA}`,
      [lembreteId, ServicoLembretes.formatar(this.agora())],
    );
    if (!envio) throw new AppError("Não dá para enviar: aviso cancelado, sessão encerrada ou jogador fora da campanha.");
    const canal = await this.enviar(envio);
    return `Mensagem enviada pelo ${canal}.`;
  }

  /** O jogador precisa continuar ativo na campanha da sessão. */
  private static readonly PARTICIPA =
    "EXISTS (SELECT 1 FROM campanha_jogadores cj WHERE cj.campanha_id = s.campanha_id " +
    "AND cj.jogador_id = l.jogador_id AND cj.ativo = TRUE)";

  private static readonly SELECT =
    "SELECT l.id, l.mensagem, j.telegram_chat_id, j.ntfy_topico, j.aceita_mensagens, " +
    "DATE_FORMAT(s.data_hora, '%d/%m/%Y às %H:%i') AS data_sessao FROM lembretes l " +
    "JOIN jogadores j ON j.id = l.jogador_id JOIN sessoes s ON s.id = l.sessao_id";

  private async enviar(envio: Envio): Promise<"ntfy" | "Telegram"> {
    if (!envio.aceita_mensagens) throw new AppError("O jogador não autorizou mensagens.");
    const { ntfy_topico: topico, telegram_chat_id: chatId } = envio;
    if (!topico && !chatId) throw new AppError("Cadastre um tópico ntfy ou Chat ID do Telegram para o jogador.");
    try {
      if (topico) await this.ntfy.enviar(topico, envio.data_sessao);
      else if (chatId) await this.telegram.enviar(chatId, envio.mensagem);
    } catch (erro) {
      const motivo = erro instanceof AppError ? erro.message : "Falha no envio.";
      await this.marcar(envio.id, "falhou", motivo.slice(0, 200));
      throw erro;
    }
    await this.marcar(envio.id, "enviado", null);
    return topico ? "ntfy" : "Telegram";
  }

  private async marcar(id: number, status: "enviado" | "falhou", detalhe: string | null): Promise<void> {
    await this.db.executar("UPDATE lembretes SET status = ?, detalhe = ? WHERE id = ?", [status, detalhe, id]);
  }

  /** Hora local no formato do MySQL (o servidor pode estar em outro fuso). */
  static formatar(data: Date): string {
    const p = (n: number) => String(n).padStart(2, "0");
    return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())} ${p(data.getHours())}:${p(data.getMinutes())}:${p(data.getSeconds())}`;
  }
}
