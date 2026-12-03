import type { ResumoPainel } from "../../shared/tipos";
import type { Banco, Executor } from "../database/Banco";
import { AppError } from "../security/AppError";
import { ServicoLembretes } from "./ServicoLembretes";

/** Regras de jogo: painel, XP e nível. */
export class ServicoJogo {
  /** XP mínimo de cada nível (tabela do D&D 5e), do 1 ao 20. */
  private static readonly XP_NIVEL = [
    0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000,
    265000, 305000, 355000,
  ];

  constructor(private readonly db: Banco) {}

  static nivelPorXp(xp: number): number {
    return ServicoJogo.XP_NIVEL.filter((minimo) => xp >= minimo).length;
  }

  /** Divide o XP da sessão entre os personagens ativos, uma única vez. */
  distribuirXp(usuarioId: number, sessaoId: number): Promise<string> {
    return this.db.transacao(async (tx) => {
      const [sessao] = await tx.consultar<{ campanha_id: number; xp_grupo: number; xp_distribuido: number; status: string }>(
        "SELECT s.campanha_id, s.xp_grupo, s.xp_distribuido, s.status FROM sessoes s " +
          "JOIN campanhas c ON c.id = s.campanha_id WHERE s.id = ? AND c.usuario_id = ? FOR UPDATE",
        [sessaoId, usuarioId],
      );
      if (!sessao) throw new AppError("Sessão não encontrada.");
      if (sessao.status !== "realizada") throw new AppError("Marque a sessão como realizada antes.");
      if (sessao.xp_distribuido) throw new AppError("O XP desta sessão já foi distribuído.");

      const personagens = await this.personagensAtivos(tx, sessao.campanha_id);
      if (personagens.length === 0) throw new AppError("A campanha não tem personagens ativos.");
      const parte = Math.floor(sessao.xp_grupo / personagens.length);
      for (const p of personagens) {
        const xp = p.xp + parte;
        // Nunca reduz um nível definido à mão pelo mestre.
        const nivel = Math.max(p.nivel, ServicoJogo.nivelPorXp(xp));
        await tx.executar("UPDATE personagens SET xp = ?, nivel = ? WHERE id = ?", [xp, nivel, p.id]);
      }
      await tx.executar("UPDATE sessoes SET xp_distribuido = TRUE WHERE id = ?", [sessaoId]);
      return `Cada um dos ${personagens.length} personagens ganhou ${parte} XP.`;
    });
  }

  private personagensAtivos(tx: Executor, campanhaId: number) {
    return tx.consultar<{ id: number; xp: number; nivel: number }>(
      "SELECT p.id, p.xp, p.nivel FROM personagens p JOIN campanha_jogadores cj ON cj.id = p.campanha_jogador_id " +
        "WHERE cj.campanha_id = ? AND cj.ativo = TRUE FOR UPDATE",
      [campanhaId],
    );
  }

  async painel(usuarioId: number): Promise<ResumoPainel> {
    const [totais] = await this.db.consultar<Omit<ResumoPainel, "proximasSessoes">>(
      "SELECT (SELECT COUNT(*) FROM campanhas WHERE usuario_id = ?) AS campanhas, " +
        "(SELECT COUNT(*) FROM personagens p JOIN campanha_jogadores cj ON cj.id = p.campanha_jogador_id " +
        "JOIN campanhas c ON c.id = cj.campanha_id WHERE c.usuario_id = ?) AS personagens, " +
        "(SELECT COUNT(*) FROM criaturas WHERE usuario_id = ?) AS criaturas, " +
        "(SELECT COUNT(*) FROM lembretes l JOIN sessoes s ON s.id = l.sessao_id JOIN campanhas c ON c.id = s.campanha_id " +
        "WHERE c.usuario_id = ? AND l.status = 'pendente' AND s.status = 'agendada' AND s.data_hora > ?) AS lembretesPendentes",
      [usuarioId, usuarioId, usuarioId, usuarioId, ServicoLembretes.formatar(new Date())],
    );
    const proximasSessoes = await this.db.consultar<ResumoPainel["proximasSessoes"][number]>(
      "SELECT s.titulo, c.nome AS campanha, s.data_hora FROM sessoes s JOIN campanhas c ON c.id = s.campanha_id " +
        "WHERE c.usuario_id = ? AND s.status = 'agendada' AND s.data_hora >= ? ORDER BY s.data_hora LIMIT 5",
      [usuarioId, ServicoLembretes.formatar(new Date())],
    );
    return { ...totais!, proximasSessoes };
  }
}
