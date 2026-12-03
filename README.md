# Mesa de RPG

Aplicação desktop para um mestre organizar campanhas de D&D. Electron + TypeScript + MySQL, interface pixel-art.
Projeto da recuperação final de DAD (Ideia 12), desenvolvido com auxílio de IA.

## Como rodar

Precisa de Node 22.18 ou mais novo (os scripts de build são `.mts` executados direto pelo Node).

```powershell
npm install
```

```powershell
Copy-Item .env.example .env
```

Edite o `.env` e escolha um dos bancos:

**Em outro servidor MySQL 8:** importe [`database/mesa_rpg.sql`](database/mesa_rpg.sql) (MySQL Workbench: File > Run SQL Script) e preencha `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` e `DB_NAME` no `.env`. Com o SQL importado não precisa do `db:setup`.

**Com Docker (em casa):**

```powershell
docker compose up -d
```

**No MySQL do laboratório:** use os dados de conexão fornecidos pelo professor. Depois crie as tabelas:

```powershell
npm run db:setup
```

> O `db:setup` usa `CREATE TABLE IF NOT EXISTS`. Se o seu banco do laboratório já tiver tabelas com os mesmos nomes (de outra aula), elas não são recriadas e o app falha. Confira antes.

**Servidor fora do seu computador** (qualquer host diferente de `127.0.0.1`/`localhost`): com `DB_SSL=false` o MySQL 8 costuma recusar a conexão, porque a senha iria sem proteção. Use `DB_SSL=true` (com o nome do servidor; com IP, informe também `DB_SSL_CA`). Se o certificado for autoassinado e você não tiver o arquivo da autoridade, `DB_SSL=sem-verificar` criptografa sem conferir quem é o servidor.

Abrir o app (na primeira vez o Electron é baixado, então precisa de internet):

```powershell
npm start
```

Na primeira abertura o app pede a criação do administrador. Não existe senha padrão. O login aceita só letras sem acento, números, ponto, hífen e sublinhado.

## Telegram

1. No Telegram, converse com `@BotFather`, use `/newbot` e copie o token.
2. Coloque o token em `TELEGRAM_BOT_TOKEN` no `.env`.
3. Cada jogador envia `/start` para o bot.
4. Em **Jogadores**, o botão **Chat IDs do bot** mostra o número de cada um (somente admin).
5. Preencha o Chat ID e marque "Aceita receber lembretes".

O lembrete é criado ao salvar uma sessão agendada e enviado um dia antes, com o app aberto ou na bandeja (não precisa estar logado). Só sai se o jogador autorizou, tem Chat ID e continua ativo na campanha; a coluna **Detalhe** mostra o motivo ligado ao jogador ou à sessão (a falta do token do bot aparece ao clicar em **Enviar**). Falha de envio é repetida após 10 minutos, no máximo 3 tentativas por abertura do app.

## Testes

```powershell
npm test
```

Os testes de integração precisam de um MySQL local no `.env` e **apagam todos os dados** dele:

```powershell
$env:TESTE_BANCO="1"; npm test
```

## Requisitos da disciplina

| Requisito | Onde está |
|---|---|
| 6+ tabelas relacionadas | [`database/schema.sql`](database/schema.sql): 10 tabelas (script completo em [`database/mesa_rpg.sql`](database/mesa_rpg.sql)) |
| CRUD de todas as entidades | [`Repositorio.ts`](src/main/repositories/Repositorio.ts), [`entidades.ts`](src/main/repositories/entidades.ts), [`TelaCrud.ts`](src/renderer/telas/TelaCrud.ts) |
| 4+ usos de API | 5, em [`clientes.ts`](src/main/api/clientes.ts) ([detalhes](docs/APIS.md)) |
| Segurança justificada | [docs/SEGURANCA.md](docs/SEGURANCA.md) |
| POO | classes em `src/main` e `src/renderer` |
| Electron com TypeScript | `src/` sem nenhum `.js` |

Mais: [arquitetura e banco](docs/ARQUITETURA.md), [guia de estudo](docs/GUIA-ESTUDO.md), [plano de commits](docs/COMMITS.md), [plano inicial](docs/PLANO.md).
