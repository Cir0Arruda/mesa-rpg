import { AppError } from "./AppError";

/** Sessão guardada só no Main, ligada à janela. A tela não consegue forjar quem está logado. */
export class Sessoes {
  private readonly abertas = new Map<number, { usuarioId: number; ultimoUso: number; marca: string }>();

  constructor(
    private readonly inatividadeMs = 30 * 60_000,
    private readonly agora: () => number = Date.now,
  ) {}

  /** "marca" é o hash da senha no momento do login: se a senha mudar, a sessão cai. */
  abrir(janelaId: number, usuarioId: number, marca = ""): void {
    this.abertas.set(janelaId, { usuarioId, ultimoUso: this.agora(), marca });
  }

  marca(janelaId: number): string | undefined {
    return this.abertas.get(janelaId)?.marca;
  }

  fechar(janelaId: number): void {
    this.abertas.delete(janelaId);
  }

  usuarioId(janelaId: number): number {
    const sessao = this.abertas.get(janelaId);
    if (!sessao) throw new AppError("Faça login para continuar.");
    if (this.agora() - sessao.ultimoUso > this.inatividadeMs) {
      this.abertas.delete(janelaId);
      throw new AppError("Sessão expirada por inatividade. Entre novamente.");
    }
    sessao.ultimoUso = this.agora();
    return sessao.usuarioId;
  }
}

/** Bloqueio temporário após várias senhas erradas (força bruta). */
export class ControleTentativas {
  private readonly falhas = new Map<string, { total: number; ate: number }>();

  constructor(
    private readonly limite = 5,
    private readonly bloqueioMs = 5 * 60_000,
    private readonly agora: () => number = Date.now,
  ) {}

  verificar(login: string): void {
    const registro = this.falhas.get(login.toLowerCase());
    if (registro && registro.total >= this.limite) {
      if (this.agora() < registro.ate) {
        throw new AppError("Muitas tentativas. Aguarde alguns minutos.");
      }
      this.falhas.delete(login.toLowerCase());
    }
  }

  falhou(login: string): void {
    const chave = login.toLowerCase();
    const total = (this.falhas.get(chave)?.total ?? 0) + 1;
    this.falhas.set(chave, { total, ate: this.agora() + this.bloqueioMs });
  }

  limpar(login: string): void {
    this.falhas.delete(login.toLowerCase());
  }
}
