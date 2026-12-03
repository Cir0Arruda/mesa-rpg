// Ponte segura: a tela só enxerga estas funções, nunca o ipcRenderer inteiro.
import { contextBridge, ipcRenderer } from "electron";
import type { ApiMesa } from "../shared/tipos";

const chamar = (canal: string, ...args: unknown[]) => ipcRenderer.invoke(canal, ...args);

const api: ApiMesa = {
  auth: {
    precisaCriarAdmin: () => chamar("auth:precisaCriarAdmin"),
    criarAdmin: (dados) => chamar("auth:criarAdmin", dados),
    entrar: (login, senha) => chamar("auth:entrar", login, senha),
    sair: () => chamar("auth:sair"),
  },
  crud: {
    meta: () => chamar("crud:meta"),
    listar: (entidade, busca) => chamar("crud:listar", entidade, busca),
    opcoes: (entidade) => chamar("crud:opcoes", entidade),
    criar: (entidade, dados) => chamar("crud:criar", entidade, dados),
    atualizar: (entidade, id, dados) => chamar("crud:atualizar", entidade, id, dados),
    excluir: (entidade, id) => chamar("crud:excluir", entidade, id),
  },
  externo: {
    buscarMagias: (nome) => chamar("externo:magias", nome),
    buscarMonstros: (nome) => chamar("externo:monstros", nome),
    traduzir: (texto, sentido) => chamar("externo:traduzir", texto, sentido),
    buscarCep: (cep) => chamar("externo:cep", cep),
    retrato: (semente) => chamar("externo:retrato", semente),
    contatosTelegram: () => chamar("externo:contatosTelegram"),
  },
  jogo: {
    painel: () => chamar("jogo:painel"),
    distribuirXp: (sessaoId) => chamar("jogo:distribuirXp", sessaoId),
    enviarLembrete: (lembreteId) => chamar("jogo:enviarLembrete", lembreteId),
  },
};

contextBridge.exposeInMainWorld("mesa", api);
