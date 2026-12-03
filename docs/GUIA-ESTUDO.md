# Guia de estudo (avaliação presencial)

Leia com o código aberto. Cada resposta aponta o arquivo: abra e ache a linha.

## Entenda primeiro

1. **Main** é o Node (banco, internet, arquivos). **Renderer** é a tela. **Preload** é a ponte entre os dois.
2. Um clique em "Salvar" faz: `TelaCrud.formulario` → `window.mesa.crud.criar` → canal `crud:criar` → `Controladores` (origem e login) → `ServicoCrud.criar` (perfil, validação, dono) → `Repositorio.criar` → `Banco.executar`.

## Banco

- **Quantas tabelas?** 10, em `database/schema.sql`.
- **Chave estrangeira, para quê?** Impede registro apontando para algo que não existe.
- **Onde há N:N?** `campanha_jogadores` e `sessao_criaturas`.
- **Por que `personagens` aponta para `campanha_jogadores`?** O personagem pertence ao jogador dentro de uma campanha.
- **O que é `ON DELETE CASCADE`?** Apagar o pai apaga os filhos.
- **Por que `UNIQUE` em lembretes?** Um aviso por jogador por sessão; `INSERT IGNORE` não duplica.
- **O que é a transação em `distribuirXp`?** Ou todos ganham XP e a sessão é marcada, ou nada muda. `FOR UPDATE` trava a linha para não distribuir duas vezes.

## Segurança

- **Como evitam SQL Injection?** `execute` com `?`: o valor vai separado do comando. Tente `' OR '1'='1` no campo de busca ou na senha (o campo login já recusa esses caracteres antes do SQL).
- **Nome de tabela entra no SQL por template. Não é perigoso?** Vem das classes, nunca do usuário; o `Map` do `ServicoCrud` recusa nomes desconhecidos.
- **O que é XSS e como evitam?** Texto virando código na tela. `Dom.el` só cria nós de texto, e a CSP bloqueia script embutido.
- **Hash é criptografia?** Não. Hash não tem volta; o bcrypt tem sal e é lento de propósito.
- **O que é `contextIsolation`?** A tela e o preload rodam em contextos separados; a tela não alcança o Node.
- **Como um mestre não vê dados de outro?** Cada repositório tem um `escopo` com o id do usuário logado, que vem da sessão no Main, não da tela.
- **E se a tela mandar `usuario_id`?** O `Validador` recusa campo não declarado.

## APIs

- **Quais e para quê?** Veja `docs/APIS.md`.
- **O que é GET e POST?** GET consulta dados. POST envia os lembretes pelo ntfy ou pelo Telegram.
- **Como o ntfy recebe o aviso?** O jogador assina o tópico gerado no cadastro. O Main publica nele a data/hora da sessão após conferir consentimento e participação.
- **Por que as chamadas ficam no Main?** A CSP impede a tela de acessar a internet, e o token fica fora dela.
- **E se o envio falhar?** O lembrete fica `falhou` e é tentado de novo após 10 minutos, no máximo 3 vezes por abertura do app.
- **E quem saiu da campanha?** Não recebe: o envio exige participação ativa.
- **Por que o login não aceita acento?** Para o MySQL, `admin` e `ádmin` são iguais; isso burlaria o bloqueio de tentativas.
- **E se a API cair?** `HttpCliente` lança `AppError` e a tela mostra o aviso.
- **Como o lembrete sai um dia antes?** `DATE_SUB(data_hora, INTERVAL 1 DAY)`; `main.ts` roda `processarPendentes` a cada 60 s.

## POO e TypeScript

- **Classe abstrata?** `Repositorio`: não se cria direto, só as filhas.
- **Interface?** `Executor` e `ApiMesa`: contratos sem implementação.
- **`private`, `protected`, `readonly`?** Só a classe; a classe e as filhas; não pode ser reatribuído.
- **Por que TypeScript?** Erros de tipo aparecem na compilação.

## Commits

Rode `git log --stat` e saiba explicar cada etapa. Como o grupo tem um integrante, qualquer commit pode ser perguntado.

## Seja honesto

O projeto foi feito com IA, o que o enunciado permite. Se perguntarem, diga isso e mostre que entendeu as decisões.
