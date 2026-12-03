// Testes com MySQL de verdade. Rodam só se TESTE_BANCO=1 e houver .env.
// Atenção: apagam todos os dados. Use apenas no banco local de desenvolvimento.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NtfyCliente, TelegramCliente } from "../src/main/api/clientes";
import { Aplicacao } from "../src/main/Aplicacao";
import { Banco } from "../src/main/database/Banco";
import { ServicoLembretes } from "../src/main/services/ServicoLembretes";
import type { NomeEntidade, UsuarioLogado } from "../src/shared/tipos";

const ligado = process.env.TESTE_BANCO === "1";

describe("Integração com MySQL", { skip: !ligado && "defina TESTE_BANCO=1" }, () => {
  let banco: Banco;
  let app: Aplicacao;
  let admin: UsuarioLogado;
  let outro: UsuarioLogado;
  const ids = {} as Record<NomeEntidade, number>;
  const dados: Record<string, () => Record<string, unknown>> = {
    campanhas: () => ({ nome: "<img src=x onerror=alert(1)>", descricao: "d", status: "ativa" }),
    jogadores: () => ({ nome: "Ana", telefone: "", telegram_chat_id: "123", aceita_mensagens: true, cep: "13484-000", endereco: "Rua A" }),
    campanha_jogadores: () => ({ campanha_id: ids.campanhas, jogador_id: ids.jogadores, ativo: true }),
    personagens: () => ({ campanha_jogador_id: ids.campanha_jogadores, nome: "Thorin", raca: "Anão", classe: "Guerreiro", nivel: 1, xp: 0, forca: 15, destreza: 12, constituicao: 14, inteligencia: 10, sabedoria: 10, carisma: 8, pv_atual: 12, pv_maximo: 12, avatar_semente: "" }),
    itens: () => ({ personagem_id: ids.personagens, nome: "Machado", quantidade: 1, peso: 3.5, descricao: "" }),
    sessoes: () => ({ campanha_id: ids.campanhas, titulo: "A mina", data_hora: "2099-05-10T19:00", cep: "", local_endereco: "", resumo: "", xp_grupo: 600, status: "agendada" }),
    criaturas: () => ({ nome: "Goblin", tipo: "monstro", classe_armadura: 15, pontos_vida: 7, forca: 8, destreza: 14, constituicao: 10, inteligencia: 10, sabedoria: 8, carisma: 8, desafio: "1/4", acoes: "Cimitarra" }),
    sessao_criaturas: () => ({ sessao_id: ids.sessoes, criatura_id: ids.criaturas, quantidade: 2 }),
  };

  before(async () => {
    process.loadEnvFile(".env");
    // Trava: estes testes apagam tudo, então só rodam em banco local.
    assert.ok(["127.0.0.1", "localhost"].includes(process.env.DB_HOST ?? ""), "TESTE_BANCO só com banco local");
    banco = new Banco(Banco.configDoAmbiente(process.env));
    app = new Aplicacao(banco, "");
    await banco.executar("DELETE FROM usuarios");
    await app.autenticacao.criarAdmin({ login: "admin", nome: "Admin", senha: "senha-de-teste" });
    admin = await app.autenticacao.entrar(1, "admin", "senha-de-teste");
    await app.crud.criar(admin, "usuarios", { login: "outro", nome: "Outro", senha: "senha-de-teste", perfil: "mestre" });
    outro = await app.autenticacao.entrar(2, "outro", "senha-de-teste");
  });

  after(async () => {
    await banco.executar("DELETE FROM usuarios");
    await banco.fechar();
  });

  it("cria, lista e atualiza as entidades", async () => {
    for (const [nome, gerar] of Object.entries(dados)) {
      const entidade = nome as NomeEntidade;
      ids[entidade] = await app.crud.criar(admin, entidade, gerar());
      await app.crud.atualizar(admin, entidade, ids[entidade], gerar());
      const lista = await app.crud.listar(admin, entidade, "");
      assert.ok(lista.some((r) => r.id === ids[entidade]), entidade);
      await app.crud.opcoes(admin, entidade);
    }
  });

  it("guarda o texto malicioso como texto", async () => {
    const [campanha] = await app.crud.listar(admin, "campanhas", "onerror");
    assert.equal(campanha?.nome, "<img src=x onerror=alert(1)>");
  });

  it("SQL Injection na busca e no login não funciona", async () => {
    assert.deepEqual(await app.crud.listar(admin, "campanhas", "' OR '1'='1"), []);
    await assert.rejects(app.autenticacao.entrar(3, "admin' OR '1'='1", "x"), /Login:/);
    await assert.rejects(app.autenticacao.entrar(3, "admin", "' OR '1'='1"), /inválidos/);
  });

  it("outro mestre não lê, altera, exclui nem vincula dados alheios", async () => {
    for (const nome of Object.keys(dados)) {
      const entidade = nome as NomeEntidade;
      assert.deepEqual(await app.crud.listar(outro, entidade, ""), [], entidade);
      await assert.rejects(app.crud.excluir(outro, entidade, ids[entidade]), /não encontrado/, entidade);
    }
    await assert.rejects(app.crud.atualizar(outro, "campanhas", ids.campanhas, dados.campanhas!()), /não encontrado/);
    await assert.rejects(app.crud.criar(outro, "itens", dados.itens!()), /não encontrado/);
    await assert.rejects(app.jogo.distribuirXp(outro.id, ids.sessoes), /não encontrada/);
  });

  it("outro mestre não aponta registros próprios para dados alheios", async () => {
    const campanha = await app.crud.criar(outro, "campanhas", { nome: "Minha", descricao: "", status: "ativa" });
    const jogador = await app.crud.criar(outro, "jogadores", { ...dados.jogadores!(), nome: "Beto" });
    const vinculo = { campanha_id: campanha, jogador_id: jogador, ativo: true };
    const meu = await app.crud.criar(outro, "campanha_jogadores", vinculo);
    for (const alheio of [{ campanha_id: ids.campanhas }, { jogador_id: ids.jogadores }]) {
      await assert.rejects(app.crud.criar(outro, "campanha_jogadores", { ...vinculo, ...alheio }), /não encontrado/);
      await assert.rejects(app.crud.atualizar(outro, "campanha_jogadores", meu, { ...vinculo, ...alheio }), /não encontrado/);
    }
    await assert.rejects(app.crud.criar(outro, "sessao_criaturas", dados.sessao_criaturas!()), /não encontrado/);
    await assert.rejects(app.crud.atualizar(outro, "criaturas", ids.criaturas, dados.criaturas!()), /não encontrado/);
    assert.ok((await app.crud.opcoes(outro, "campanhas")).every((o) => o.id !== ids.campanhas));
    const [aviso] = await app.crud.listar(admin, "lembretes", "");
    await assert.rejects(app.crud.exigir(outro, "lembretes", aviso!.id), /não encontrado/);
    await assert.rejects(app.crud.criar(outro, "usuarios", { login: "x", nome: "X", senha: "senha-de-teste", perfil: "admin" }), /administradores/);
    await assert.rejects(app.autenticacao.criarAdmin({ login: "x", nome: "X", senha: "senha-de-teste" }), /já foi criado/);
    await app.crud.excluir(outro, "campanhas", campanha);
    await app.crud.excluir(outro, "jogadores", jogador);
  });

  it("busca pelo nome relacionado", async () => {
    assert.equal((await app.crud.listar(admin, "sessao_criaturas", "Goblin")).length, 1);
    assert.equal((await app.crud.listar(admin, "itens", "Thorin")).length, 1);
    assert.equal((await app.crud.listar(admin, "personagens", "Ana")).length, 1);
    assert.equal((await app.crud.listar(admin, "sessoes", "onerror")).length, 1);
    assert.equal((await app.crud.listar(admin, "lembretes", "Ana")).length, 1);
  });

  it("envia o aviso um dia antes, repete após falha e ignora quem saiu da campanha", async () => {
    let agora = new Date(2099, 4, 9, 20, 0);
    let cai = true;
    const enviados: string[] = [];
    const telegram = new TelegramCliente("1:abc", async (_url, { corpo }) => {
      if (cai) throw new Error("sem internet");
      enviados.push((corpo as { chat_id: string }).chat_id);
      return { ok: true };
    });
    const servico = new ServicoLembretes(banco, telegram, () => agora);
    const status = async () => (await app.crud.listar(admin, "lembretes", ""))[0]!.status;

    assert.equal(await servico.processarPendentes(), 0);
    assert.equal(await status(), "falhou");

    cai = false;
    agora = new Date(2099, 4, 9, 20, 30);
    await app.crud.atualizar(admin, "campanha_jogadores", ids.campanha_jogadores, { ...dados.campanha_jogadores!(), ativo: false });
    assert.equal(await servico.processarPendentes(), 0);
    await assert.rejects(servico.enviarAgora((await app.crud.listar(admin, "lembretes", ""))[0]!.id), /fora da campanha/);

    await app.crud.atualizar(admin, "campanha_jogadores", ids.campanha_jogadores, dados.campanha_jogadores!());
    assert.equal(await servico.processarPendentes(), 1);
    assert.deepEqual(enviados, ["123"]);
    assert.equal(await status(), "enviado");
    assert.equal(await servico.processarPendentes(), 0);
  });

  it("envia pelo ntfy sem token do Telegram, somente com consentimento", async () => {
    const topico = "rpg-1211c2e2-f28b-4397-affa-763866071e34";
    const jogador = { ...dados.jogadores!(), ntfy_topico: topico };
    const [lembrete] = await app.crud.listar(admin, "lembretes", "");
    const chamadas: unknown[] = [];
    const ntfy = new NtfyCliente(async (_url, { corpo }) => {
      chamadas.push(corpo);
      return { event: "message", id: "teste", topic: topico };
    });
    const servico = new ServicoLembretes(banco, new TelegramCliente(""), () => new Date(2099, 4, 9, 20), ntfy);

    await assert.rejects(app.crud.atualizar(admin, "jogadores", ids.jogadores, { ...jogador, ntfy_topico: "publico" }), /Gerar tópico/);
    await app.crud.atualizar(admin, "jogadores", ids.jogadores, { ...jogador, aceita_mensagens: false });
    await assert.rejects(servico.enviarAgora(lembrete!.id), /não autorizou/);
    assert.deepEqual(chamadas, []);

    await app.crud.atualizar(admin, "jogadores", ids.jogadores, jogador);
    await banco.executar("UPDATE lembretes SET status = 'pendente' WHERE id = ?", [lembrete!.id]);
    assert.equal(await servico.processarPendentes(), 1);
    assert.equal(await servico.processarPendentes(), 0);
    assert.deepEqual(chamadas, [{ topic: topico, title: "Mesa de RPG", message: "Lembrete de sessão de RPG em 10/05/2099 às 19:00." }]);
    assert.equal((await app.crud.listar(admin, "lembretes", ""))[0]!.status, "enviado");

    await app.crud.atualizar(admin, "jogadores", ids.jogadores, dados.jogadores!());
  });

  it("não deixa criar aviso repetido e derruba a sessão quando a senha muda", async () => {
    await assert.rejects(
      app.crud.criar(admin, "lembretes", { sessao_id: ids.sessoes, jogador_id: ids.jogadores, mensagem: "x", enviar_em: "2099-05-09T10:00", status: "pendente" }),
      /já tem um aviso/,
    );
    await app.crud.atualizar(admin, "usuarios", outro.id, { login: "outro", nome: "Outro", senha: "outra-senha-forte", perfil: "mestre" });
    await assert.rejects(app.autenticacao.usuarioAtual(2), /login/);
    outro = await app.autenticacao.entrar(2, "outro", "outra-senha-forte");
  });

  it("mestre comum não gerencia usuários; ninguém exclui a si mesmo", async () => {
    await assert.rejects(async () => app.crud.listar(outro, "usuarios", ""), /administradores/);
    await assert.rejects(app.crud.excluir(admin, "usuarios", admin.id), /próprio/);
    await assert.rejects(
      app.crud.atualizar(admin, "usuarios", admin.id, { login: "admin", nome: "Admin", senha: "", perfil: "mestre" }),
      /próprio perfil/,
    );
    const lista = await app.crud.listar(admin, "usuarios", "");
    assert.ok(lista.every((u) => !("senha_hash" in u)));
  });

  it("cria o lembrete um dia antes da sessão", async () => {
    const [lembrete] = await app.crud.listar(admin, "lembretes", "");
    assert.equal(lembrete?.enviar_em, "2099-05-09 19:00:00");
    assert.match(String(lembrete?.mensagem), /A mina/);
    ids.lembretes = lembrete!.id;
    await app.crud.atualizar(admin, "lembretes", ids.lembretes, {
      sessao_id: ids.sessoes, jogador_id: ids.jogadores, mensagem: "Não esqueça!", enviar_em: "2099-05-09T10:00", status: "pendente",
    });
  });

  it("sessão remarcada refaz o aviso já enviado, sem mexer em texto escrito à mão", async () => {
    const remarcar = (data_hora: string) => app.crud.atualizar(admin, "sessoes", ids.sessoes, { ...dados.sessoes!(), data_hora });
    await remarcar("2099-06-01T20:00");
    let [lembrete] = await app.crud.listar(admin, "lembretes", "");
    assert.equal(lembrete?.mensagem, "Não esqueça!");

    await app.crud.atualizar(admin, "lembretes", ids.lembretes, {
      sessao_id: ids.sessoes, jogador_id: ids.jogadores, mensagem: "Lembrete: a sessão antiga", enviar_em: "2099-05-31T20:00", status: "enviado",
    });
    await remarcar("2099-07-02T18:00");
    [lembrete] = await app.crud.listar(admin, "lembretes", "");
    assert.equal(lembrete?.status, "pendente");
    assert.equal(lembrete?.enviar_em, "2099-07-01 18:00:00");
  });

  it("salvar a sessão não apaga texto editado à mão; título novo atualiza o automático", async () => {
    const salvar = (titulo: string) => app.crud.atualizar(admin, "sessoes", ids.sessoes, { ...dados.sessoes!(), data_hora: "2099-07-02T18:00", titulo });
    const editar = (mensagem: string) => app.crud.atualizar(admin, "lembretes", ids.lembretes, {
      sessao_id: ids.sessoes, jogador_id: ids.jogadores, mensagem, enviar_em: "2099-07-01T08:00", status: "pendente",
    });
    const mensagem = async () => (await app.crud.listar(admin, "lembretes", ""))[0]!.mensagem;
    const manual = 'Lembrete: a sessão "A mina" é em 02/07/2099 às 18:00. Traga os dados.';
    await editar(manual);
    await salvar("Outro título");
    assert.equal(await mensagem(), manual);
    await editar('Lembrete: a sessão "A mina" é em 02/07/2099 às 18:00.');
    await salvar("Outro título");
    assert.match(String(await mensagem()), /Outro título/);
  });

  it("distribui o XP uma única vez e sobe o nível", async () => {
    await app.crud.atualizar(admin, "sessoes", ids.sessoes, { ...dados.sessoes!(), status: "realizada" });
    assert.match(await app.jogo.distribuirXp(admin.id, ids.sessoes), /600 XP/);
    await assert.rejects(app.jogo.distribuirXp(admin.id, ids.sessoes), /já foi/);
    const [personagem] = await app.crud.listar(admin, "personagens", "");
    assert.equal(personagem?.nivel, 2);
    assert.equal((await app.jogo.painel(admin.id)).personagens, 1);
  });

  it("exclui todas as entidades", async () => {
    const ordem: NomeEntidade[] = ["lembretes", "sessao_criaturas", "itens", "personagens", "sessoes", "criaturas", "campanha_jogadores", "jogadores", "campanhas"];
    for (const entidade of ordem) {
      await app.crud.excluir(admin, entidade, ids[entidade]);
      assert.deepEqual(await app.crud.listar(admin, entidade, ""), [], entidade);
    }
    await app.crud.excluir(admin, "usuarios", outro.id);
  });
});
