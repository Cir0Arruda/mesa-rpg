import axios from "axios";
import { AppError } from "../security/AppError";

export interface OpcoesHttp {
  params?: Record<string, string | number>;
  corpo?: unknown;
  binario?: boolean;
}

/** Contrato de transporte: os testes usam um falso, sem internet. */
export type Transporte = (url: string, opcoes: OpcoesHttp) => Promise<unknown>;

const transporteAxios: Transporte = async (url, { params, corpo, binario }) => {
  const resposta = await axios.request({
    url,
    method: corpo ? "POST" : "GET",
    params, // o axios codifica o texto digitado antes de colocar na URL
    data: corpo,
    timeout: 15_000,
    maxContentLength: 2_000_000,
    maxRedirects: 0, // não sai do endereço fixo
    responseType: binario ? "arraybuffer" : "json",
  });
  return resposta.data;
};

/** Base dos clientes de API: endereço fixo no código, HTTPS, tempo e tamanho limitados. */
export abstract class HttpCliente {
  protected abstract readonly base: string;
  protected abstract readonly servico: string;

  constructor(private readonly transporte: Transporte = transporteAxios) {}

  protected async pedir(caminho: string, opcoes: OpcoesHttp = {}): Promise<unknown> {
    try {
      return await this.transporte(this.base + caminho, opcoes);
    } catch {
      // O erro original não é repassado: a URL pode conter o token do Telegram.
      throw new AppError(`Não foi possível consultar ${this.servico}. Verifique a internet e tente de novo.`);
    }
  }

  // A resposta de uma API é dado não confiável: tudo é convertido e limitado.
  protected texto(valor: unknown, max = 5000): string {
    return typeof valor === "string" || typeof valor === "number" ? String(valor).slice(0, max) : "";
  }

  protected numero(valor: unknown, padrao: number, min: number, max: number): number {
    const n = Number(valor);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : padrao;
  }

  protected objeto(valor: unknown): Record<string, unknown> {
    return typeof valor === "object" && valor !== null ? (valor as Record<string, unknown>) : {};
  }

  protected lista(valor: unknown): Record<string, unknown>[] {
    return Array.isArray(valor) ? valor.map((v) => this.objeto(v)) : [];
  }
}
