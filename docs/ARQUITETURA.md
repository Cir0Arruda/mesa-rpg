# Arquitetura

## Caminho de um clique

```
Tela (renderer)  ->  window.mesa (preload)  ->  ipcMain.handle (Controladores)
   ->  Serviço  ->  Repositório  ->  Banco (execute)  ->  MySQL
```

## Camadas

| Pasta | Papel | Classes |
|---|---|---|
| `main/` | janela, menu, bandeja, agendador | `MesaRpg`, `Aplicacao` |
| `main/ipc` | porta de entrada, confere origem e login | `Controladores` |
| `main/services` | regras de negócio | `ServicoAutenticacao`, `ServicoCrud`, `ServicoLembretes`, `ServicoJogo` |
| `main/repositories` | SQL | `Repositorio` (abstrata) e uma subclasse por tabela |
| `main/database` | conexão e transação | `Banco` |
| `main/security` | validação, senha, sessão | `Validador`, `Senhas`, `Sessoes`, `ControleTentativas` |
| `main/api` | integrações | `HttpCliente` (abstrata) e 5 clientes |
| `renderer/` | interface | `App`, `Tela`, `TelaCrud` e subclasses, `Dom`, `Icones` |
| `shared/` | tipos dos dois lados | |

## POO na prática

- **Herança:** `CampanhaRepositorio extends Repositorio`; `TelaSessoes extends TelaCrud`.
- **Polimorfismo:** `preparar()`, `colunasDoDono()`, `acoesDaLinha()` mudam por subclasse.
- **Encapsulamento:** sessões e tentativas de login são campos privados.
- **Injeção de dependência:** `Aplicacao` monta os objetos; os testes trocam o banco e o HTTP por falsos.

## Banco de dados

```mermaid
erDiagram
  usuarios ||--o{ campanhas : possui
  usuarios ||--o{ jogadores : cadastra
  usuarios ||--o{ criaturas : cadastra
  campanhas ||--o{ campanha_jogadores : tem
  jogadores ||--o{ campanha_jogadores : participa
  campanha_jogadores ||--o| personagens : joga_com
  personagens ||--o{ itens : carrega
  campanhas ||--o{ sessoes : registra
  sessoes ||--o{ sessao_criaturas : encontra
  criaturas ||--o{ sessao_criaturas : aparece
  sessoes ||--o{ lembretes : gera
  jogadores ||--o{ lembretes : recebe
```

Decisões:

- `campanha_jogadores` resolve o N:N: um jogador pode estar em várias campanhas.
- `personagens.campanha_jogador_id` é `UNIQUE`: um personagem por jogador em cada campanha.
- `sessao_criaturas` é o N:N entre sessões e criaturas, com quantidade.
- `UNIQUE (sessao_id, jogador_id)` em `lembretes` impede aviso duplicado.
- `ON DELETE CASCADE`: excluir o pai apaga os filhos; a tela avisa antes.
- Normalização: o endereço é guardado como um texto só, uma simplificação consciente.

## Uso de IA, MCP e RAG

O plano foi escrito antes do código. `CLAUDE.md` guarda as regras do projeto e `.claude/skills/novo-crud` o passo a passo para uma nova entidade.

- **MCP:** não é necessário. O app conversa com os serviços por HTTP; não há ferramenta externa que a IA precise operar.
- **RAG:** não é necessário. As regras de D&D vêm da Open5e por busca de nome, sem documentos próprios para consultar.
