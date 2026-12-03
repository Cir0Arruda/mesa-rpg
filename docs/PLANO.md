# Plano: Mesa de RPG (Recuperação Final de DAD)

Este documento registra o plano original. Para a configuração atual do ntfy e do Telegram, consulte [APIs](APIS.md) e o [README](../README.md#lembretes-de-sessão).

**Entrega:** 03/12, até 19:30, via GitHub.
**Nota:** avaliação presencial (peso 6) e avaliação por IA (peso 4).

Fontes: `heheheh.pdf` (requisitos), `mesa rpg.pdf` (Ideia 12), o exemplo de feedback e as aulas de DAD em https://willcotil.github.io/aulas2026/.

## 1. Requisitos e como serão atendidos

| Requisito | Como atender | Como conferir |
|---|---|---|
| Banco relacional, 6+ tabelas com FK | MySQL, 10 tabelas | `database/schema.sql` |
| CRUD completo em **todas** as entidades | Criar, listar, editar e excluir em cada tabela | Tabela da seção 3 e testes |
| API em 4+ situações distintas | 5 integrações HTTP reais | Seção 4 |
| Segurança justificada | Seção 5 | `docs/SEGURANCA.md` |
| Lógica em classes (POO) | Repositórios, serviços, controladores e clientes de API | `src/` |
| Electron + TypeScript | `strict: true`, nenhum `.js` de lógica no código-fonte | `src/` só com `.ts` |
| GitHub, `willcotil` colaborador desde o início | Adicionar antes do primeiro commit de código | Configurações do repositório |
| Commits por etapa e por todos os membros | Seção 8 | `git log` |

### Pedidos do cliente (Ideia 12)

| Pedido | Tela |
|---|---|
| Campanhas, cada uma com um grupo de jogadores | Campanhas, Jogadores |
| Personagem: raça, classe, nível, atributos, PV, inventário | Ficha do personagem |
| Sessões: data, resumo, XP do grupo | Sessões |
| Monstros e NPCs com ficha de combate | Bestiário |
| Consultar magia ou monstro só digitando o nome | Grimório |
| Tradução rápida | Tradutor, também dentro do Grimório |
| Avisar jogadores um dia antes | Lembretes automáticos |

## 2. Tecnologias

- **Electron + TypeScript**, compilado com `tsc`, sem framework de interface.
- **MySQL com `mysql2`**, como nas aulas. Em casa roda em Docker; no laboratório usa o servidor da escola. A conexão vem de um arquivo `.env`, fora do Git.
- **`axios`** só no processo Main (Aula 8).
- **`bcryptjs`** para senhas.
- **Testes** com o executor nativo do Node.

Estrutura (segue a separação main/renderer da Aula 10):

```
src/
  main/        janela, tray, menu, preload
    database/      Banco e criação das tabelas
    repositories/  um por entidade
    services/      regras de negócio, agendador de lembretes
    api/           HttpCliente e um cliente por API
    ipc/           controladores com checagem de sessão
    security/      senha, sessão, validação
  renderer/    telas, componentes, tema pixel-art
  shared/      tipos usados pelos dois lados
database/      schema.sql
docs/          arquitetura, DER, segurança, APIs, guia de estudo
tests/
```

## 3. Banco de dados

| Tabela | Guarda | Chaves estrangeiras |
|---|---|---|
| `usuarios` | mestre/admin, hash da senha, perfil | |
| `campanhas` | nome, descrição, status | `usuario_id` |
| `jogadores` | nome, contato, chat do Telegram, consentimento, CEP e endereço | `usuario_id` |
| `campanha_jogadores` | quem joga em qual campanha (N:N) | `campanha_id`, `jogador_id` |
| `personagens` | raça, classe, nível, 6 atributos, PV, avatar | `campanha_jogador_id` (único) |
| `itens` | inventário: nome, quantidade, peso | `personagem_id` |
| `sessoes` | data, local, resumo, XP, status | `campanha_id` |
| `criaturas` | monstro ou NPC: CA, PV, atributos, ações | `usuario_id` |
| `sessao_criaturas` | criaturas usadas na sessão (N:N) | `sessao_id`, `criatura_id` |
| `lembretes` | mensagem, data de envio, status | `sessao_id`, `jogador_id` |

As 10 terão criar, listar, editar e excluir na interface, com confirmação antes de excluir (Aula 5).

## 4. APIs (critério crítico)

O mínimo é de **4 situações distintas**. O plano tem 5, cada uma com fonte e finalidade próprias. Buscar magia e buscar monstro contam como **uma só** (mesma fonte).

| # | API | Uso no sistema | Chave |
|---|---|---|---|
| 1 | Open5e | Buscar magia ou monstro pelo nome e importar para o Bestiário | não |
| 2 | MyMemory | Traduzir descrições do inglês | não |
| 3 | Telegram Bot | Enviar de verdade o lembrete da sessão | token do bot |
| 4 | ViaCEP | Preencher o endereço do local da sessão e do jogador | não |
| 5 | DiceBear | Gerar o retrato pixel-art do personagem | não |

Situação dos testes em 02/12: Open5e, MyMemory, ViaCEP e DiceBear responderam. O Telegram respondeu na página inicial; o envio só pode ser testado com o token. A `dnd5eapi.co` não respondeu (tempo esgotado), por isso a escolha da Open5e.

- O feedback de exemplo reprovou um link `wa.me` como integração. Aqui o envio é feito pela API do Telegram.
- Cada jogador precisa mandar `/start` para o bot uma vez.
- Os lembretes saem com o app aberto ou na bandeja. Se estava fechado, os pendentes saem na próxima abertura, desde que a sessão ainda não tenha passado.
- O MyMemory limita o tamanho de cada texto, então textos longos são divididos.

Regras para as 5 integrações:
- Chamadas somente no Main, com endereço fixo no código, HTTPS, tempo limite e limite de tamanho.
- O texto digitado é codificado antes de entrar na URL.
- A resposta é tratada como **não confiável**: o formato é validado e o conteúdo é exibido só como texto.
- Se a API falhar, a tela mostra um aviso e o resto do app continua funcionando.

## 5. Segurança (critério crítico)

### 5.1 XSS (Aula 9)
- Dados do banco, do usuário e das APIs entram na tela só com `textContent` e criação de elementos. **Nenhum `innerHTML` com dados**, e um teste procura por isso no código.
- CSP: `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'`.
- Sem script ou estilo dentro do HTML e sem `eval`.
- O retrato do DiceBear é baixado pelo Main, conferido como PNG e entregue como `data:`.
- Mensagens do Telegram vão como texto puro, sem `parse_mode`.

### 5.2 SQL injection
- Todo valor vai por `?` com `execute()` do `mysql2`. Nunca concatenar.
- Nomes de tabela e coluna não aceitam `?`, então vêm de uma lista fixa no código.
- Nas buscas com `LIKE`, `%` e `_` digitados são escapados.
- `multipleStatements` desligado.
- No Docker, o app usa um usuário que só lê e grava dados, sem alterar tabelas. No laboratório vale a conta que a escola fornece.

### 5.3 Login e controle de acesso
- Senha com hash bcrypt, mínimo de 8 e máximo de 72 bytes (limite do bcrypt). O hash nunca sai do Main.
- Sem usuário ou senha padrão: o primeiro administrador é criado na primeira abertura.
- Bloqueio temporário após várias falhas e mensagem igual para usuário ou senha errados.
- Sessão guardada no Main, com expiração por inatividade e logout.
- Perfis: **admin** gerencia usuários; **mestre** gerencia só as próprias campanhas.
- Ninguém muda o próprio perfil, e o último administrador não pode ser excluído.
- Ler, criar, editar e excluir conferem o dono, inclusive nas tabelas filhas (item, personagem, sessão, lembrete) e nos vínculos N:N.

### 5.4 Electron e IPC
- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
- O preload expõe funções específicas, nunca o `ipcRenderer` inteiro.
- Cada canal confere origem, sessão, perfil e formato dos dados.
- Só os campos previstos são aceitos (não dá para enviar `perfil` ou `usuario_id` por fora).
- Novas janelas, navegação externa e pedidos de permissão são bloqueados.
- DevTools desligado na versão empacotada.

### 5.5 Segredos e dados pessoais
- Credenciais do banco e token do Telegram no `.env`, fora do Git.
- Erros e logs não mostram senha, token nem a URL do Telegram (ela contém o token).
- A tela recebe mensagens de erro genéricas, sem detalhes do banco.
- LGPD: coletar o mínimo, registrar o consentimento do jogador para receber mensagens e apagar os dados junto com o cadastro.
- O tradutor avisa que o texto é enviado a um serviço externo.
- Dependências conferidas com `npm audit`.

### 5.6 Testes que provam as proteções

| Teste | Resultado esperado |
|---|---|
| Cadastrar `<img src=x onerror=alert(1)>` como nome | é guardado e mostrado como texto |
| Digitar `' OR '1'='1` no login e na busca | login recusado, busca sem vazamento |
| Chamar um canal IPC sem estar logado | recusado (conferido no código; sem teste automático) |
| Mestre A pedir ou alterar dado do mestre B | recusado |
| Mestre tentar gerenciar usuários | recusado |
| Errar a senha várias vezes | bloqueio temporário |

### 5.7 Limitações assumidas
- O app desktop conecta direto no MySQL, então quem tiver acesso ao computador pode ler o `.env`.
- A conexão com o MySQL do laboratório pode não ser criptografada.

Essas duas ficam escritas em `docs/SEGURANCA.md`, com o que seria feito em produção (uma API no meio e TLS).

## 6. Interface pixel-art

- Fontes pixel instaladas no projeto (sem carregar de fora, por causa da CSP).
- Bordas "de bloco", botões que afundam, paleta de taverna e masmorra.
- Ícones desenhados em pixel, barra de PV em blocos, retratos do DiceBear.
- Layout de desktop da Aula 10: menu lateral, topo e área central com rolagem própria.
- Menu nativo, bandeja e diálogos (Aulas 13 a 15).
- CSS próprio em vez de Bootstrap, para o visual pixel.

## 7. Para não repetir os erros do feedback de exemplo

- Nenhuma entidade só com "criar e listar".
- Cinco APIs, uma de folga caso o avaliador não aceite alguma.
- Nada de simular integração.
- Toda decisão incomum fica justificada na documentação.

## 8. Etapas e commits

| Etapa | Conteúdo |
|---|---|
| 1 | Repositório, `.gitignore`, TypeScript, Electron, documentação inicial |
| 2 | Schema, conexão, repositório base |
| 3 | Login, sessão, usuários, validação |
| 4 | Tema pixel-art e layout |
| 5 | CRUD: campanhas, jogadores, participações |
| 6 | CRUD: personagens e itens |
| 7 | CRUD: sessões, criaturas, criaturas da sessão |
| 8 | APIs: Open5e, MyMemory, ViaCEP, DiceBear |
| 9 | Lembretes, Telegram, agendador, bandeja |
| 10 | Testes, README, guia de estudo |

Regras:
- Cada membro faz commits próprios, com o próprio nome e e-mail, das partes que ficarem com ele. Ele precisa ler e entender antes de commitar.
- Sem commit em nome de outra pessoa e sem alterar datas.
- Como o prazo é curto, o histórico vai ficar concentrado em um ou dois dias. É melhor assim do que um histórico falso.

## 9. Uso de IA (recomendação do enunciado)

- Este plano é a arquitetura feita antes do código.
- Um arquivo `CLAUDE.md` com as regras do projeto e uma skill para criar um CRUD no padrão.
- MCP e RAG: o app não precisa de nenhum dos dois, e a documentação explica por quê.

## 10. Preparação para a prova presencial

`docs/GUIA-ESTUDO.md` com o caminho de um clique até o MySQL e perguntas prováveis sobre banco, segurança, APIs e POO, com respostas.

## Ajustes feitos na implementação

O código foi feito a partir deste plano.

- **Telas:** Taverna (painel), uma tela por entidade, Grimório, Tradutor, Dados e combate.
- **Visual:** tema taverna (roxo escuro e ouro), fontes Press Start 2P e VT323.
- **Extras:** rolador de dados, ordem de iniciativa, distribuição de XP com subida de nível.
- **Banco:** colunas em `database/schema.sql`, diagrama em `docs/ARQUITETURA.md`.
- **Grupo:** um integrante, responsável pelas 12 etapas de `docs/COMMITS.md`.
