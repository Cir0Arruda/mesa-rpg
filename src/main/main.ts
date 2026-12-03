import { app, BrowserWindow, dialog, Menu, nativeImage, session, Tray } from "electron";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Aplicacao } from "./Aplicacao";
import { Banco } from "./database/Banco";
import { Controladores } from "./ipc/Controladores";

/** Janela, menu, bandeja e agendador de lembretes. */
class MesaRpg {
  private janela: BrowserWindow | null = null;
  private tray: Tray | null = null;
  private saindo = false;
  private readonly pagina = path.join(__dirname, "../renderer/index.html");

  async iniciar(): Promise<void> {
    if (!app.requestSingleInstanceLock()) return app.quit();
    await app.whenReady();
    try {
      process.loadEnvFile(path.join(app.getAppPath(), ".env"));
      const banco = new Banco(Banco.configDoAmbiente(process.env));
      await banco.consultar("SELECT 1 FROM usuarios LIMIT 1");
      const aplicacao = new Aplicacao(banco, process.env.TELEGRAM_BOT_TOKEN ?? "");
      new Controladores(aplicacao, pathToFileURL(this.pagina).href).registrar();
      this.agendar(aplicacao);
    } catch (erro) {
      const codigo = (erro as { code?: string }).code ?? (erro as Error).message;
      dialog.showErrorBox("Erro ao iniciar", `Não foi possível conectar ao banco (${codigo}).\nConfira o .env e se as tabelas foram criadas.\nServidor remoto: veja DB_SSL no .env.example.`);
      return app.exit(1);
    }
    session.defaultSession.setPermissionRequestHandler((_conteudo, _permissao, responder) => responder(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    this.criarMenu();
    this.criarBandeja();
    this.criarJanela();
    app.on("second-instance", () => this.mostrar());
    app.on("before-quit", () => (this.saindo = true));
  }

  private criarJanela(): void {
    this.janela = new BrowserWindow({
      width: 1200,
      height: 800,
      minWidth: 900,
      minHeight: 600,
      backgroundColor: "#1a1420",
      title: "Mesa de RPG",
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        devTools: !app.isPackaged,
      },
    });
    // A tela não abre janelas nem navega para fora.
    this.janela.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    this.janela.webContents.on("will-navigate", (evento) => evento.preventDefault());
    // Fechar só esconde: o app segue na bandeja para enviar os lembretes.
    this.janela.on("close", (evento) => {
      if (this.saindo) return;
      evento.preventDefault();
      this.janela?.hide();
    });
    void this.janela.loadFile(this.pagina);
  }

  private mostrar(): void {
    this.janela?.show();
    this.janela?.focus();
  }

  private criarMenu(): void {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: "Mesa",
          submenu: [
            { label: "Recarregar tela", role: "reload" },
            { type: "separator" },
            { label: "Sair", accelerator: "CmdOrCtrl+Q", click: () => app.quit() },
          ],
        },
        { label: "Editar", role: "editMenu" },
        {
          label: "Ajuda",
          submenu: [
            {
              label: "Sobre",
              click: () => void dialog.showMessageBox({ message: "Mesa de RPG", detail: "Controle de campanhas de D&D." }),
            },
          ],
        },
      ]),
    );
  }

  private criarBandeja(): void {
    this.tray = new Tray(MesaRpg.iconeD20());
    this.tray.setToolTip("Mesa de RPG");
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Abrir", click: () => this.mostrar() },
        { label: "Sair de vez", click: () => app.quit() },
      ]),
    );
    this.tray.on("double-click", () => this.mostrar());
  }

  /** Ícone desenhado pixel a pixel (formato BGRA). */
  private static iconeD20() {
    const desenho = ["...##...", "..####..", ".##..##.", "##.##.##", "##.##.##", ".##..##.", "..####..", "...##..."];
    const lado = 16;
    const buffer = Buffer.alloc(lado * lado * 4);
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        if (desenho[y >> 1]![x >> 1] === "#") buffer.set([0x3c, 0xc4, 0xf2, 0xff], (y * lado + x) * 4);
      }
    }
    return nativeImage.createFromBitmap(buffer, { width: lado, height: lado });
  }

  private agendar(aplicacao: Aplicacao): void {
    const rodar = () => aplicacao.lembretes.processarPendentes().catch(() => console.error("Falha ao processar lembretes."));
    void rodar(); // pendências de quando o app estava fechado
    setInterval(rodar, 60_000);
  }
}

void new MesaRpg().iniciar();
