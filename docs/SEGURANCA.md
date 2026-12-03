# Segurança

O sistema guarda dados pessoais de jogadores (nome, telefone, endereço, Telegram) e vários mestres podem usar o mesmo banco.

| Risco | Decisão | Onde | Teste |
|---|---|---|---|
| SQL Injection | `execute()` com `?`; tabelas e colunas vêm do código; `LIKE` escapado; `multipleStatements: false` | `Banco`, `Repositorio` | `seguranca`, `banco` |
| XSS | só `createElement` e nós de texto, sem `innerHTML`; CSP `default-src 'none'` | `Dom`, `index.html` | `seguranca` |
| Senha vazada | bcrypt custo 12; 8 caracteres a 72 bytes; hash nunca vai para a tela | `Senhas`, `UsuarioRepositorio` | ambos |
| Força bruta | 5 erros bloqueiam o login por 5 minutos; a tentativa conta antes da conferência (vale para pedidos simultâneos); login sem acentos, porque o MySQL os ignora na comparação; mensagem única | `ControleTentativas`, `ServicoAutenticacao`, `Validador` | `seguranca` |
| Senha padrão | não existe; o admin é criado no primeiro acesso | `ServicoAutenticacao` | `banco` |
| Sessão forjada | sessão só no Main, ligada à janela, expira em 30 min parado; cai se a senha mudar ou a tela recarregar | `Sessoes` | ambos (a queda ao recarregar não tem teste) |
| Escalada de privilégio | perfis admin e mestre conferidos no Main; ninguém muda o próprio perfil nem se exclui | `ServicoCrud`, `UsuarioRepositorio` | `banco` |
| Acesso a dados de outro mestre (IDOR) | toda leitura e escrita usa o `escopo` do dono, inclusive nas referências enviadas | `Repositorio`, `ServicoCrud` | `banco` |
| Campo enviado por fora (mass assignment) | campo não declarado é recusado | `Validador` | `seguranca` |
| Tela acessando o sistema | `contextIsolation`, `sandbox`, sem `nodeIntegration`; preload com funções específicas | `main.ts`, `preload.ts` | |
| IPC de origem estranha | confere o quadro principal e a URL da página | `Controladores` | |
| Navegação e permissões | novas janelas, navegação e permissões negadas | `main.ts` | |
| Resposta maliciosa de API | HTTPS, host fixo sem redirecionamento, tempo e tamanho limitados, campos convertidos, exibidos como texto | `HttpCliente`, `clientes` | |
| Aviso para quem saiu | o envio exige participação ativa na campanha | `ServicoLembretes` | `banco` |
| Token exposto | `.env` fora do Git; o erro de rede não repassa a URL | `HttpCliente` | `seguranca` |
| Vazamento por erro | a tela recebe mensagem genérica; o log registra só o código | `Controladores` | |
| Privilégio no banco | no Docker o app não altera tabelas | `usuario-app.sh` | |
| Dados pessoais (LGPD) | consentimento antes de enviar mensagem; exclusão em cascata; aviso no tradutor | `ServicoLembretes`, schema | |

## Limitações conhecidas

- O app conecta direto no MySQL: quem controla o computador consegue ler o `.env`. Em produção haveria uma API no meio.
- Sem `DB_SSL`, a conexão com um servidor na rede não é criptografada. `DB_SSL=true` confere o certificado e o nome do servidor; com endereço IP exige `DB_SSL_CA`. `DB_SSL=sem-verificar` criptografa sem conferir: quem interceptar a rede pode obter a senha do banco.
- A separação entre mestres é feita pelo app. Quem tiver as credenciais do `.env` lê tudo com um cliente MySQL.
- O bot do Telegram é um só: um mestre que saiba o Chat ID de alguém consegue enviar mensagem, e o consentimento é uma caixa marcada pelo mestre.
- No ntfy público, quem souber o nome do tópico pode ler ou publicar nele. O app gera um tópico aleatório por jogador e envia só a data/hora da sessão. Compartilhe o tópico apenas com o assinante, pois o serviço pode guardar o aviso temporariamente.
- O CEP é enviado ao ViaCEP; sem semente de retrato, o nome do personagem vai para o DiceBear.
- Um mestre comum não troca a própria senha; pede ao admin.
- Se a criação do aviso falhar depois de salvar a sessão, o erro só aparece no console; confira a tela Lembretes.
- Duas cópias do app abertas no mesmo banco podem repetir um aviso.
- O bloqueio de tentativas fica na memória e zera quando o app reinicia.
- A leitura dos Chat IDs mostra todos que falaram com o bot, por isso é restrita ao admin.
- No laboratório vale a conta da escola, que tem permissão para alterar tabelas.
