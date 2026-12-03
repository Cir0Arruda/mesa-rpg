---
name: novo-crud
description: Adiciona uma nova entidade com CRUD completo no padrão do projeto Mesa de RPG.
---

1. Criar a tabela em `database/schema.sql`, com chave estrangeira para uma tabela existente, e copiar o mesmo comando para `database/mesa_rpg.sql`.
2. Acrescentar o nome em `NomeEntidade` (`src/shared/tipos.ts`).
3. Criar a subclasse de `Repositorio` em `entidades.ts`: `tabela`, `campos`, `rotuloSql` e `escopo` (um único `?`).
4. Registrar em `Aplicacao.ts`.
5. Adicionar o item de menu em `renderer/app.ts`.
6. Incluir a entidade em `tests/banco.test.ts`, inclusive o teste de acesso por outro mestre.
7. Rodar `npm test`.
