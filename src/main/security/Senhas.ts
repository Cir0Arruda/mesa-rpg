import bcrypt from "bcryptjs";

/** Senhas nunca são guardadas em texto puro, só o hash bcrypt. */
export class Senhas {
  private static readonly CUSTO = 12;
  /** Hash usado quando o login não existe, para o tempo de resposta ser parecido. */
  private readonly hashFalso = bcrypt.hashSync("usuario-inexistente", Senhas.CUSTO);

  gerarHash(senha: string): Promise<string> {
    return bcrypt.hash(senha, Senhas.CUSTO);
  }

  conferir(senha: string, hash: string | undefined): Promise<boolean> {
    return bcrypt.compare(senha, hash ?? this.hashFalso);
  }
}
