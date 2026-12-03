// Monta os objetos do sistema (injeção de dependências). Não usa nada do Electron.
import { Open5eCliente, RetratoCliente, TelegramCliente, TradutorCliente, ViaCepCliente } from "./api/clientes";
import { Banco } from "./database/Banco";
import {
  CampanhaRepositorio,
  CriaturaRepositorio,
  EncontroRepositorio,
  ItemRepositorio,
  JogadorRepositorio,
  LembreteRepositorio,
  ParticipacaoRepositorio,
  PersonagemRepositorio,
  SessaoRepositorio,
} from "./repositories/entidades";
import { UsuarioRepositorio } from "./repositories/UsuarioRepositorio";
import { Senhas } from "./security/Senhas";
import { ControleTentativas, Sessoes } from "./security/Sessoes";
import { Validador } from "./security/Validador";
import { ServicoAutenticacao } from "./services/ServicoAutenticacao";
import { ServicoCrud } from "./services/ServicoCrud";
import { ServicoJogo } from "./services/ServicoJogo";
import { ServicoLembretes } from "./services/ServicoLembretes";

export class Aplicacao {
  readonly validador = new Validador();
  readonly autenticacao: ServicoAutenticacao;
  readonly crud: ServicoCrud;
  readonly jogo: ServicoJogo;
  readonly lembretes: ServicoLembretes;
  readonly regras = new Open5eCliente();
  readonly tradutor = new TradutorCliente();
  readonly viaCep = new ViaCepCliente();
  readonly retratos = new RetratoCliente();
  readonly telegram: TelegramCliente;

  constructor(readonly banco: Banco, tokenTelegram: string) {
    const senhas = new Senhas();
    const usuarios = new UsuarioRepositorio(banco, senhas);
    this.autenticacao = new ServicoAutenticacao(usuarios, senhas, new Sessoes(), new ControleTentativas(), this.validador);
    this.crud = new ServicoCrud(
      [
        usuarios,
        new CampanhaRepositorio(banco),
        new JogadorRepositorio(banco),
        new ParticipacaoRepositorio(banco),
        new PersonagemRepositorio(banco),
        new ItemRepositorio(banco),
        new SessaoRepositorio(banco),
        new CriaturaRepositorio(banco),
        new EncontroRepositorio(banco),
        new LembreteRepositorio(banco),
      ],
      this.validador,
    );
    this.telegram = new TelegramCliente(tokenTelegram);
    this.lembretes = new ServicoLembretes(banco, this.telegram);
    this.jogo = new ServicoJogo(banco);
    this.crud.depoisDeSalvar("sessoes", (_u, id) => this.lembretes.sincronizarSessao(id));
    this.crud.depoisDeSalvar("campanha_jogadores", (_u, id) => this.lembretes.sincronizarParticipacao(id));
  }
}
