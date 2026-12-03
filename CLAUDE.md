# Mesa de RPG: regras para assistentes de IA

- Lógica só em TypeScript, em classes. `strict` ligado.
- Verificação: `npm test`. Com MySQL local: `TESTE_BANCO=1` (apaga os dados).
- SQL só em `repositories/` e `services/`, sempre com `?`.
- Na tela, nunca `innerHTML`; use `Dom.el`.
- Internet só no Main, por uma subclasse de `HttpCliente`.
- Todo canal IPC novo passa por `Controladores.logado`.
- Todo repositório novo precisa de `escopo` (dono dos dados).
- Textos da interface em português.
