// Tipos usados pelos dois processos. Aqui só há tipos (nada é executado).

export type NomeEntidade =
  | "usuarios"
  | "campanhas"
  | "jogadores"
  | "campanha_jogadores"
  | "personagens"
  | "itens"
  | "sessoes"
  | "criaturas"
  | "sessao_criaturas"
  | "lembretes";

export type TipoCampo =
  | "texto"
  | "textoLongo"
  | "inteiro"
  | "decimal"
  | "dataHora"
  | "opcao"
  | "booleano"
  | "referencia"
  | "senha"
  | "cep";

export interface Campo {
  nome: string;
  rotulo: string;
  tipo: TipoCampo;
  obrigatorio?: boolean;
  min?: number;
  max?: number;
  opcoes?: string[];
  referencia?: NomeEntidade;
  padrao?: string | number | boolean;
  /** Aparece como coluna na tabela da tela. */
  naTabela?: boolean;
}

export type Valor = string | number | boolean | null;
export type Registro = Record<string, Valor> & { id: number };
export type Dados = Record<string, Valor>;

export interface Opcao {
  id: number;
  rotulo: string;
}

export type Perfil = "admin" | "mestre";

export interface UsuarioLogado {
  id: number;
  login: string;
  nome: string;
  perfil: Perfil;
}

export interface MetaEntidade {
  nome: NomeEntidade;
  campos: Campo[];
}

export interface Magia {
  nome: string;
  nivel: string;
  escola: string;
  tempo: string;
  alcance: string;
  componentes: string;
  duracao: string;
  descricao: string;
  fonte: string;
}

export interface Monstro {
  nome: string;
  classe_armadura: number;
  pontos_vida: number;
  forca: number;
  destreza: number;
  constituicao: number;
  inteligencia: number;
  sabedoria: number;
  carisma: number;
  desafio: string;
  acoes: string;
  fonte: string;
}

export interface Endereco {
  cep: string;
  endereco: string;
}

export interface ContatoTelegram {
  chatId: string;
  nome: string;
}

export interface ResumoPainel {
  campanhas: number;
  personagens: number;
  criaturas: number;
  lembretesPendentes: number;
  proximasSessoes: { titulo: string; campanha: string; data_hora: string }[];
}

export type Resposta<T> = { ok: true; dados: T } | { ok: false; erro: string };

/** Tudo que o preload expõe para a tela. */
export interface ApiMesa {
  auth: {
    precisaCriarAdmin(): Promise<Resposta<boolean>>;
    criarAdmin(dados: Dados): Promise<Resposta<null>>;
    entrar(login: string, senha: string): Promise<Resposta<UsuarioLogado>>;
    sair(): Promise<Resposta<null>>;
  };
  crud: {
    meta(): Promise<Resposta<MetaEntidade[]>>;
    listar(entidade: NomeEntidade, busca: string): Promise<Resposta<Registro[]>>;
    opcoes(entidade: NomeEntidade): Promise<Resposta<Opcao[]>>;
    criar(entidade: NomeEntidade, dados: Dados): Promise<Resposta<number>>;
    atualizar(entidade: NomeEntidade, id: number, dados: Dados): Promise<Resposta<null>>;
    excluir(entidade: NomeEntidade, id: number): Promise<Resposta<null>>;
  };
  externo: {
    buscarMagias(nome: string): Promise<Resposta<Magia[]>>;
    buscarMonstros(nome: string): Promise<Resposta<Monstro[]>>;
    traduzir(texto: string, sentido: "en-pt" | "pt-en"): Promise<Resposta<string>>;
    buscarCep(cep: string): Promise<Resposta<Endereco>>;
    retrato(semente: string): Promise<Resposta<string>>;
    contatosTelegram(): Promise<Resposta<ContatoTelegram[]>>;
  };
  jogo: {
    painel(): Promise<Resposta<ResumoPainel>>;
    distribuirXp(sessaoId: number): Promise<Resposta<string>>;
    enviarLembrete(lembreteId: number): Promise<Resposta<string>>;
  };
}
