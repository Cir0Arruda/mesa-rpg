# Plano de commits

Roteiro para versionar o projeto por etapas. O grupo tem um integrante, que commita todas as etapas com o próprio nome e e-mail.

## Antes

- Criem o repositório no GitHub e adicionem `willcotil` **antes** do primeiro commit.
- Configure a identidade:

```powershell
git config user.name "Seu Nome"
```

```powershell
git config user.email "seu-email-do-github"
```

- O `.env` nunca entra. Confiram com `git status`.

## Etapas (nesta ordem)

| # | Arquivos | Mensagem | Responsável |
|---|---|---|---|
| 1 | `package.json`, `package-lock.json`, `tsconfig*.json`, `.gitignore`, `.gitattributes`, `scripts/`, `CLAUDE.md`, `.claude/` | chore: estrutura do projeto Electron com TypeScript | |
| 2 | `database/`, `docker-compose.yml`, `.env.example`, `src/shared/`, `src/main/database/` | feat: banco com 10 tabelas e conexão | |
| 3 | `src/main/security/` | feat: validação, senhas e sessões | |
| 4 | `src/main/repositories/` | feat: repositórios com escopo por usuário | |
| 5 | `src/main/services/ServicoCrud.ts`, `ServicoAutenticacao.ts` | feat: autenticação e CRUD | |
| 6 | `src/main/api/` | feat: integrações com as APIs | |
| 7 | `ServicoLembretes.ts`, `ServicoJogo.ts`, `src/main/Aplicacao.ts` | feat: lembretes e distribuição de XP | |
| 8 | `src/main/ipc/`, `preload.ts`, `main.ts` | feat: IPC, janela, menu e bandeja | |
| 9 | `src/renderer/index.html`, `estilo.css`, `ui/` | feat: tema pixel-art | |
| 10 | `src/renderer/telas/`, `app.ts` | feat: telas do sistema | |
| 11 | `tests/` | test: segurança e integração | |
| 12 | `README.md`, `docs/` | docs: arquitetura, segurança e guia | |

## Honestidade

O histórico vai ficar concentrado em pouco tempo. Não mude as datas. Se der, faça um ajuste seu de verdade (um campo, uma validação, um detalhe visual) e commite: ajuda a entender o código.

A coluna "Responsável" pode ficar em branco, pois todas as etapas são do mesmo integrante.
