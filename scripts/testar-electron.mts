import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

let target;
for (let attempt = 0; attempt < 60; attempt++) {
  try {
    const response = await fetch("http://127.0.0.1:9336/json/list", { signal: AbortSignal.timeout(700) });
    target = (await response.json()).find((page) => page.type === "page" && page.url.includes("/renderer/index.html"));
    if (target) break;
  } catch {}
  await delay(500);
}
assert.ok(target, "Electron não publicou a janela.");

const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});
const pending = new Map();
const exceptions = [];
let nextId = 0;
socket.addEventListener("message", ({ data }) => {
  const message = JSON.parse(data);
  if (message.method === "Runtime.exceptionThrown") {
    exceptions.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  }
  if (pending.has(message.id)) {
    const handler = pending.get(message.id);
    pending.delete(message.id);
    handler(message);
  }
});
const request = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  pending.set(id, (reply) => reply.error ? reject(Error(reply.error.message)) : resolve(reply.result));
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const r = await request("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
async function expectText(text, selector) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = await evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(text)})`);
    if (found) return;
    await delay(150);
  }
  throw Error(`Não apareceu: ${text}. Tela: ${await evaluate("document.body.innerText.slice(0, 400)")}. Erros: ${exceptions.join(" | ")}`);
}
const clickText = (label, selector = "button") => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => el.textContent.trim() === ${JSON.stringify(label)}).click()`);

try {
  await request("Runtime.enable");
  await expectText("Primeiro acesso", "#raiz");
  assert.equal(await evaluate("typeof require"), "undefined");
  assert.equal(await evaluate("typeof window.mesa.crud.criar"), "function");
  await evaluate(`(() => {
    const [login, nome, senha] = document.querySelectorAll(".login input");
    login.value = "smoke-admin";
    nome.value = "Admin de teste";
    senha.value = "apenas-para-o-teste-visual";
    document.querySelector(".login form").requestSubmit();
  })()`);
  await expectText("Identifique-se", ".login");
  await evaluate(`(() => {
    const [login, senha] = document.querySelectorAll(".login input");
    login.value = "smoke-admin";
    senha.value = "apenas-para-o-teste-visual";
    document.querySelector(".login form").requestSubmit();
  })()`);
  await expectText("Jogadores", "nav");
  await clickText("Jogadores", "nav button");
  await expectText("+ Novo", ".conteudo");
  await clickText("+ Novo", ".conteudo button");
  await expectText("Gerar tópico ntfy", ".fundo-modal");
  await clickText("Gerar tópico ntfy", ".fundo-modal button");
  const topico = await evaluate(`(() => {
    const form = document.querySelector(".fundo-modal form");
    const topico = [...form.querySelectorAll("input")].find((input) => input.value.startsWith("rpg-")).value;
    form.querySelector("input").value = "Jogador de teste";
    form.querySelector('input[type="checkbox"]').checked = true;
    form.requestSubmit();
    return topico;
  })()`);
  assert.match(topico, /^rpg-[a-f0-9-]{36}$/);
  await expectText("Jogador de teste", ".conteudo tbody");
  const [jogador] = (await evaluate('window.mesa.crud.listar("jogadores", "")')).dados;
  assert.equal(jogador.ntfy_topico, topico);
  assert.equal(Boolean(jogador.aceita_mensagens), true);
  console.log("Janela, primeiro acesso, login e cadastro de jogador validados.");

  const publicar = await evaluate(`(async () => {
    async function criar(entidade, dados) {
      const resposta = await window.mesa.crud.criar(entidade, dados);
      if (!resposta.ok) throw new Error(entidade + ": " + resposta.erro);
      return resposta.dados;
    }
    const campanha = await criar("campanhas", { nome: "Campanha de teste", status: "ativa" });
    await criar("campanha_jogadores", { campanha_id: campanha, jogador_id: ${jogador.id}, ativo: true });
    const sessao = await criar("sessoes", {
      campanha_id: campanha, titulo: "Sessão de teste",
      data_hora: "2099-06-01T19:00", status: "agendada", xp_grupo: 0,
    });
    const lembretes = await window.mesa.crud.listar("lembretes", "");
    if (!lembretes.ok) throw new Error("Falha ao consultar lembretes");
    return lembretes.dados.find((lembrete) => lembrete.sessao_id === sessao);
  })()`);
  assert.equal(publicar?.status, "pendente");
  await clickText("Lembretes", "nav button");
  await expectText("Sessão de teste", ".conteudo tbody");
  const envio = await evaluate(`window.mesa.jogo.enviarLembrete(${publicar.id})`);
  assert.equal(envio?.ok, true, JSON.stringify(envio));
  const listaFinal = await evaluate('window.mesa.crud.listar("lembretes", "")');
  assert.equal(listaFinal.dados.find((item) => item.id === publicar.id)?.status, "enviado");
  console.log("Campanha, sessão, lembrete automático, envio real pelo ntfy e status gravado no MySQL validados.");

  await evaluate("window.mesa.auth.sair()");
  const aposSair = await evaluate('window.mesa.crud.listar("jogadores", "")');
  assert.equal(aposSair.ok, false);
  console.log("IPC de dados recusado após o logout.");
} finally {
  socket.close();
}

