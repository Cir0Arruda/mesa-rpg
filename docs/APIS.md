# APIs

Todas são chamadas só no processo Main, por classes que herdam de `HttpCliente`.

| # | Serviço | Classe | Endpoint | Onde no app | Chave |
|---|---|---|---|---|---|
| 1 | Open5e (regras) | `Open5eCliente` | `GET /v1/spells/`, `GET /v1/monsters/` | Grimório e importação para o Bestiário | não |
| 2 | MyMemory (tradução) | `TradutorCliente` | `GET /get` | Tradutor e Grimório | não |
| 3 | Telegram Bot (mensagem) | `TelegramCliente` | `POST sendMessage`, `GET getUpdates`, `GET getMe` (teste) | Lembretes e Chat IDs | token |
| 4 | ViaCEP (endereço) | `ViaCepCliente` | `GET /ws/{cep}/json/` | Jogadores e Sessões | não |
| 5 | DiceBear (retrato) | `RetratoCliente` | `GET /9.x/pixel-art/png` | Ficha do personagem | não |
| 6 | ntfy (notificação) | `NtfyCliente` | `POST /` com JSON | Lembrete de sessão | não |

O ntfy e o Telegram atendem à mesma situação e contam uma vez na exigência da disciplina. O ntfy envia data e hora a um tópico aleatório assinado pelo jogador e tem preferência quando os dois canais estão configurados. O Telegram é opcional e precisa de um token e de um Chat ID.

Cuidados comuns: sem seguir redirecionamentos, tempo limite de 15 s, resposta de no máximo 2 MB, `params` codificados pelo axios, mensagem amigável quando falha.
