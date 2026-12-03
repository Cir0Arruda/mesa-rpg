import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { describe, it } from "node:test";
import {
  NtfyCliente, Open5eCliente, RetratoCliente, TelegramCliente, TradutorCliente, ViaCepCliente,
} from "../src/main/api/clientes";

describe("Contratos das APIs", () => {
  it("consulta regras do Open5e e prepara a ficha do monstro", async () => {
    const regras = new Open5eCliente(async (url, { params }) => {
      assert.equal(params?.name__icontains, url.endsWith("/spells/") ? "Fireball" : "Goblin");
      if (url === "https://api.open5e.com/v1/spells/") {
        return { results: [{ name: "Fireball", level: "3rd-level", desc: "A bright streak." }] };
      }
      assert.equal(url, "https://api.open5e.com/v1/monsters/");
      return { results: [{ name: "Goblin", armor_class: 15, hit_points: 7, actions: [{ name: "Scimitar", desc: "Attack" }] }] };
    });
    assert.equal((await regras.magias("Fireball"))[0]?.descricao, "A bright streak.");
    const [goblin] = await regras.monstros("Goblin");
    assert.equal(goblin?.classe_armadura, 15);
    assert.equal(goblin?.acoes, "Scimitar: Attack");
  });

  it("traduz o texto no sentido solicitado e rejeita uma recusa do MyMemory", async () => {
    let status = 200;
    const tradutor = new TradutorCliente(async (url, { params }) => {
      assert.equal(url, "https://api.mymemory.translated.net/get");
      assert.deepEqual(params, { q: "Good morning!", langpair: "en|pt-br" });
      return { responseStatus: status, responseData: { translatedText: "Bom dia!" } };
    });
    assert.equal(await tradutor.traduzir("Good morning!", "en-pt"), "Bom dia!");
    status = 429;
    await assert.rejects(tradutor.traduzir("Good morning!", "en-pt"), /recusou/);
  });

  it("carrega a imagem do DiceBear como PNG e recusa respostas fora do formato", async () => {
    const imagem = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6DlAAAAAASUVORK5CYII=", "base64");
    const retrato = new RetratoCliente(async (url, { params, binario }) => {
      assert.equal(url, "https://api.dicebear.com/9.x/pixel-art/png");
      assert.equal(binario, true);
      assert.equal(params?.size, 128);
      return params?.seed === "imagem" ? imagem : Buffer.from("<svg/>");
    });
    assert.equal(await retrato.gerar("imagem"), `data:image/png;base64,${imagem.toString("base64")}`);
    await assert.rejects(retrato.gerar("svg"), /Retrato inválido/);
  });

  it("identifica o bot, lista contatos e envia texto pelo Telegram", async () => {
    const chamadas: string[] = [];
    const bot = new TelegramCliente("123:token-ficticio", async (url, opcoes) => {
      const metodo = new URL(url).pathname.split("/").at(-1)!;
      chamadas.push(metodo);
      if (metodo === "getMe") return { ok: true, result: { is_bot: true } };
      if (metodo === "getUpdates") return { ok: true, result: [{ message: { chat: { id: 123, first_name: "Ana" } } }] };
      assert.deepEqual(opcoes.corpo, { chat_id: "123", text: "Sessão amanhã." });
      return { ok: true };
    });

    await bot.verificarBot();
    assert.deepEqual(await bot.contatos(), [{ chatId: "123", nome: "Ana" }]);
    await bot.enviar("123", "Sessão amanhã.");
    assert.deepEqual(chamadas, ["getMe", "getUpdates", "sendMessage"]);
    await assert.rejects(new TelegramCliente("").verificarBot(), /TELEGRAM_BOT_TOKEN/);
  });

  it("publica uma notificação no tópico ntfy e exige confirmação", async () => {
    const topico = `rpg-${randomUUID()}`;
    let confirmado = true;
    const cliente = new NtfyCliente(async (url, opcoes) => {
      assert.equal(url, "https://ntfy.sh/");
      assert.deepEqual(opcoes.corpo, {
        topic: topico, title: "Mesa de RPG", message: "Lembrete de sessão de RPG em 10/05/2099 às 19:00.",
      });
      return { id: "mensagem", event: "message", topic: confirmado ? topico : "outro" };
    });
    await cliente.enviar(topico, "10/05/2099 às 19:00");
    confirmado = false;
    await assert.rejects(cliente.enviar(topico, "10/05/2099 às 19:00"), /não confirmou/);
    await assert.rejects(cliente.enviar("topico-facil", "10/05/2099 às 19:00"), /Gere um tópico/);
  });
});

describe("APIs reais", { skip: process.env.TESTE_APIS_REAIS !== "1" && "defina TESTE_APIS_REAIS=1" }, () => {
  it("Open5e devolve uma magia e um monstro pesquisados pelo nome", async () => {
    const regras = new Open5eCliente();
    const [magias, monstros] = await Promise.all([regras.magias("Fireball"), regras.monstros("Goblin")]);
    assert.ok(magias.some((magia) => /fireball/i.test(magia.nome)));
    assert.ok(monstros.some((monstro) => /goblin/i.test(monstro.nome)));
  });

  it("MyMemory traduz para português", async () => {
    const traducao = await new TradutorCliente().traduzir("Good morning!", "en-pt");
    assert.match(traducao, /bom dia/i);
  });

  it("ViaCEP retorna o endereço de um CEP conhecido", async () => {
    const endereco = await new ViaCepCliente().buscar("01001-000");
    assert.match(endereco.endereco, /São Paulo/);
  });

  it("DiceBear retorna uma imagem PNG", async () => {
    const retrato = await new RetratoCliente().gerar("mesa-rpg-teste");
    assert.match(retrato, /^data:image\/png;base64,iVBORw0KGgo/);
  });

  it("ntfy aceita o lembrete em um tópico descartável criado para o teste", async () => {
    await new NtfyCliente().enviar(`rpg-${randomUUID()}`, "uma data fictícia de teste");
  });

  it("Telegram confirma a identidade do bot quando há token", async (t) => {
    if (existsSync(".env")) process.loadEnvFile(".env");
    const bot = new TelegramCliente(process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "");
    if (!bot.configurado) return t.skip("configure TELEGRAM_BOT_TOKEN");
    await bot.verificarBot();
    const chatId = process.env.TELEGRAM_TEST_CHAT_ID?.trim();
    if (chatId) {
      assert.match(chatId, /^-?\d{1,19}$/);
      await bot.enviar(chatId, "Teste de integração do Mesa de RPG.");
    }
  });
});
