import type { Campo, Dados, Valor } from "../../shared/tipos";
import { AppError } from "./AppError";

/** Valida no processo Main tudo que chega da tela. A tela não é confiável. */
export class Validador {
  /** Aceita somente os campos declarados (impede "mass assignment"). */
  validar(campos: Campo[], entrada: unknown, criando: boolean): Dados {
    if (typeof entrada !== "object" || entrada === null || Array.isArray(entrada)) {
      throw new AppError("Dados inválidos.");
    }
    const objeto = entrada as Record<string, unknown>;
    const permitidos = new Set(campos.map((c) => c.nome));
    for (const chave of Object.keys(objeto)) {
      if (!permitidos.has(chave)) throw new AppError(`Campo não permitido: ${chave.slice(0, 40)}`);
    }

    const saida: Dados = {};
    for (const campo of campos) {
      // Senha em branco na edição significa "não alterar".
      const bruto = objeto[campo.nome];
      if (campo.tipo === "senha" && !criando && (bruto === undefined || bruto === "")) continue;
      saida[campo.nome] = this.validarCampo(campo, bruto, criando);
    }
    return saida;
  }

  /** Sem acentos: o MySQL trata "admin" e "ádmin" como iguais, o que burlaria o bloqueio. */
  login(valor: unknown): string {
    const login = this.texto(valor, "Login", 40, 1);
    if (!/^[A-Za-z0-9._-]+$/.test(login)) {
      throw new AppError("Login: use só letras sem acento, números, ponto, hífen e sublinhado.");
    }
    return login;
  }

  id(valor: unknown): number {
    if (typeof valor !== "number" || !Number.isSafeInteger(valor) || valor <= 0) {
      throw new AppError("Identificador inválido.");
    }
    return valor;
  }

  texto(valor: unknown, rotulo: string, max: number, min = 0): string {
    if (typeof valor !== "string") throw new AppError(`${rotulo}: texto inválido.`);
    const limpo = valor.trim();
    if (limpo.length < min) throw new AppError(`${rotulo}: informe ao menos ${min} caractere(s).`);
    if (limpo.length > max) throw new AppError(`${rotulo}: máximo de ${max} caracteres.`);
    return limpo;
  }

  private validarCampo(campo: Campo, bruto: unknown, criando: boolean): Valor {
    const vazio = bruto === undefined || bruto === null || bruto === "";
    if (campo.tipo === "booleano") return bruto === true;
    if (vazio) {
      if (campo.obrigatorio) throw new AppError(`${campo.rotulo} é obrigatório.`);
      // Número sem valor usa o padrão, para não gravar NULL em coluna obrigatória.
      if (campo.tipo === "inteiro" || campo.tipo === "decimal") {
        if (!criando) throw new AppError(`${campo.rotulo}: informe um número.`);
        return Number(campo.padrao ?? 0);
      }
      return null;
    }

    switch (campo.tipo) {
      case "inteiro":
      case "decimal":
        return this.numero(campo, bruto);
      case "referencia":
        return this.id(Number(bruto));
      case "opcao":
        if (typeof bruto !== "string" || !campo.opcoes?.includes(bruto)) {
          throw new AppError(`${campo.rotulo}: opção inválida.`);
        }
        return bruto;
      case "dataHora":
        return this.dataHora(campo, bruto);
      case "cep": {
        const digitos = String(bruto).replace(/\D/g, "");
        if (digitos.length !== 8) throw new AppError(`${campo.rotulo}: o CEP tem 8 dígitos.`);
        return digitos;
      }
      case "senha": {
        const senha = String(bruto);
        if (senha.length < 8) throw new AppError("A senha precisa de ao menos 8 caracteres.");
        // O bcrypt ignora o que passa de 72 bytes.
        if (Buffer.byteLength(senha, "utf8") > 72) throw new AppError("Senha longa demais.");
        return senha;
      }
      default:
        return this.texto(bruto, campo.rotulo, campo.max ?? 255, campo.obrigatorio ? 1 : 0);
    }
  }

  private numero(campo: Campo, bruto: unknown): number {
    const n = Number(bruto);
    const min = campo.min ?? 0;
    const max = campo.max ?? 1_000_000;
    if (!Number.isFinite(n) || (campo.tipo === "inteiro" && !Number.isInteger(n))) {
      throw new AppError(`${campo.rotulo}: número inválido.`);
    }
    if (n < min || n > max) throw new AppError(`${campo.rotulo}: use um valor entre ${min} e ${max}.`);
    return n;
  }

  private dataHora(campo: Campo, bruto: unknown): string {
    const partes = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(:\d{2})?$/.exec(String(bruto));
    if (!partes) throw new AppError(`${campo.rotulo}: data inválida.`);
    const [, ano, mes, dia, hora, minuto] = partes;
    const data = new Date(Number(ano), Number(mes) - 1, Number(dia));
    if (data.getMonth() !== Number(mes) - 1 || Number(hora) > 23 || Number(minuto) > 59) {
      throw new AppError(`${campo.rotulo}: data inexistente.`);
    }
    return `${ano}-${mes}-${dia} ${hora}:${minuto}:00`;
  }
}
