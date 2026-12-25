import { existsSync } from "node:fs";
import { join, normalize, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, shell } from "electron";
import { texts, type Lang } from "../shared/texts.ts";
import type { MangaDraft, MangaInfo, MangaPatch } from "../shared/types.ts";
import { Library } from "./library.ts";

const RENDERER = join(__dirname, "../renderer");
const devUrl = app.isPackaged ? undefined : process.env["ELECTRON_RENDERER_URL"];

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(start);

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' app: blob: data:",
  "font-src 'self' data: blob:",
].join("; ");

let window: BrowserWindow;
let t = texts.es;

async function serve(path: string): Promise<Response> {
  const { body, headers } = await net.fetch(pathToFileURL(path).href);
  return new Response(body, {
    headers: {
      "content-type": headers.get("content-type") ?? "application/octet-stream",
      "content-security-policy": CSP,
      "access-control-allow-origin": "*", // en desarrollo la interfaz vive en localhost
    },
  });
}

function buildMenu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: t.viewMenu, submenu: [{ role: "togglefullscreen", label: t.fullscreen }, { role: "toggleDevTools", visible: !app.isPackaged }] },
    ]),
  );
}

async function start(): Promise<void> {
  const library = new Library(join(app.getPath("userData"), "library"));
  await library.sweep();
  const drafts = new Map<string, MangaDraft>();

  // app://ui/... = la interfaz; app://cover/<id> = portadas; app://page/<id>/<n> = páginas de CBR y CBZ
  protocol.handle("app", async (request) => {
    const url = new URL(request.url);
    const path = decodeURIComponent(url.pathname);
    try {
      if (url.host === "cover") return await serve(join(library.dir(path.slice(1)), "cover.jpg"));
      const [, id, page] = /^\/([^/]+)\/(\d+)$/.exec(path) ?? [];
      if (url.host === "page" && page) return await serve(join(library.dir(id), "pages", page));
      const file = normalize(join(RENDERER, path));
      if (url.host === "ui" && file.startsWith(RENDERER + sep)) return await serve(file);
    } catch {
      // identificador inválido o archivo inexistente
    }
    return new Response(null, { status: 404 });
  });

  ipcMain.handle("setLang", (_event, lang: Lang) => {
    t = lang === "en" ? texts.en : texts.es;
    buildMenu();
  });
  ipcMain.handle("list", () => library.list());
  ipcMain.handle("pick", async (_event, folder: string | null) => {
    const result = await dialog.showOpenDialog(window, {
      title: t.addTitle,
      buttonLabel: t.add,
      defaultPath: folder && existsSync(folder) ? folder : app.getPath("downloads"),
      properties: ["openFile", "multiSelections"],
      filters: [{ name: "PDF, CBR, CBZ", extensions: ["pdf", "cbr", "cbz", "rar", "zip"] }],
    });
    return result.filePaths;
  });
  ipcMain.handle("guess", (_event, path: string, fallback: string) => library.guess(path, fallback));
  ipcMain.handle("begin", async (_event, path: string, series: string) => {
    const draft = await library.begin(path, series);
    drafts.set(draft.id, draft);
    return draft;
  });
  ipcMain.handle("finish", async (_event, id: string, info: MangaInfo, cover: Uint8Array) => {
    const draft = drafts.get(id);
    if (!draft) throw new Error("Importación desconocida");
    const manga = await library.finish(draft, info, cover);
    drafts.delete(id);
    return manga;
  });
  ipcMain.handle("discard", async (_event, id: string) => {
    drafts.delete(id);
    await library.discard(id);
  });
  ipcMain.handle("saveProgress", (_event, id: string, page: number) => library.saveProgress(id, page));
  ipcMain.handle("update", (_event, id: string, patch: MangaPatch) => library.update(id, patch));
  ipcMain.handle("size", (_event, id: string) => library.size(id));
  ipcMain.handle("read", (_event, id: string, begin: number, end: number) => library.read(id, begin, end));
  ipcMain.handle("remove", async (_event, id: string) => {
    const { title } = await library.get(id);
    const { response } = await dialog.showMessageBox(window, {
      type: "question",
      message: t.removeQuestion(title),
      detail: t.removeDetail,
      buttons: [t.remove, t.cancel],
      defaultId: 1,
      cancelId: 1,
    });
    if (response !== 0) return false;
    await shell.trashItem(library.dir(id));
    return true;
  });

  buildMenu();

  window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 720,
    minHeight: 520,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#F6F8F7",
    webPreferences: { preload: join(__dirname, "../preload/index.js"), sandbox: true, contextIsolation: true },
  });
  window.once("ready-to-show", () => window.show());
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  app.on("second-instance", () => {
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on("window-all-closed", () => app.quit());

  await window.loadURL(devUrl ?? "app://ui/index.html");
}
