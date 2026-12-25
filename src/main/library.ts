import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { extractPages } from "./archive.ts";
import type { Manga, MangaDraft, MangaInfo, MangaPatch } from "../shared/types.ts";

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const VOLUME = /(?:\b(?:vol(?:umen|ume)?|tomo|v|t|cap(?:[ií]tulo)?|ch(?:apter)?)\.?\s*\d.*|(?:^|[\s#-])\d+(?:[.-]\d+)?)$/i;
const GENERIC_FOLDER = /^(downloads?|descargas|desktop|escritorio|documents?|documentos|mangas?|pdfs?|libros|books)$/i;

const clean = (name: string) =>
  name.replace(/\[[^\]]*\]|\([^)]*\)/g, " ").replace(/_/g, " ").replace(/\s+/g, " ").trim() || name;

/** "One_Piece v01 (2003) [Digital].pdf" → "One Piece v01" */
export function titleFrom(path: string): string {
  return clean(basename(path, extname(path)));
}

/** "One Piece v01" → "One Piece"; "Tomo 01" → "" */
export function seriesFrom(title: string): string {
  return title.replace(VOLUME, "").replace(/[\s\-–—,:#]+$/, "");
}

/** "Vagabond/Tomo 01.pdf" → "Vagabond" */
function seriesFromFolder(path: string): string {
  const folder = clean(basename(dirname(path)));
  return GENERIC_FOLDER.test(folder) ? "" : seriesFrom(folder);
}

/** Por contenido, no por extensión: muchos .cbr son en realidad ZIP. */
async function kindOf(path: string): Promise<"pdf" | "zip" | "rar"> {
  const file = await open(path, "r");
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(1024), 0, 1024, 0);
    const head = buffer.subarray(0, bytesRead);
    if (head.indexOf("PK\x03\x04") === 0) return "zip";
    if (head.indexOf("Rar!\x1a\x07") === 0) return "rar";
    if (head.includes("%PDF-")) return "pdf";
    throw new Error("NOT_MANGA");
  } finally {
    await file.close();
  }
}

/** Una carpeta por manga. Sin meta.json, la importación no terminó. */
export class Library {
  private writes = Promise.resolve();
  private root: string;

  constructor(root: string) {
    this.root = root;
  }

  dir(id: string): string {
    if (!ID.test(id)) throw new Error("Identificador inválido");
    return join(this.root, id);
  }

  private async meta(id: string): Promise<Manga> {
    const saved: Manga = JSON.parse(await readFile(join(this.dir(id), "meta.json"), "utf8"));
    // los tomos guardados por la versión 0.1 no tienen estos campos
    return { ...saved, favorite: saved.favorite ?? false, read: saved.read ?? saved.lastPage >= saved.pageCount, series: saved.series ?? seriesFrom(saved.title) };
  }

  /** Escritura atómica: un corte de luz no deja un meta.json a medias. */
  private async save(manga: Manga): Promise<void> {
    const file = join(this.dir(manga.id), "meta.json");
    await writeFile(`${file}.tmp`, JSON.stringify(manga, null, 2));
    await rename(`${file}.tmp`, file);
  }

  async list(): Promise<Manga[]> {
    await mkdir(this.root, { recursive: true });
    const ids = (await readdir(this.root)).filter((name) => ID.test(name));
    const found = await Promise.all(ids.map((id) => this.meta(id).catch(() => null)));
    return found
      .filter((manga) => manga !== null)
      .sort((a, b) => Math.max(b.readAt, b.addedAt) - Math.max(a.readAt, a.addedAt));
  }

  /** Borra copias de importaciones interrumpidas. Llamar solo al iniciar. */
  async sweep(): Promise<void> {
    await mkdir(this.root, { recursive: true });
    for (const id of (await readdir(this.root)).filter((name) => ID.test(name))) {
      const files = await readdir(this.dir(id));
      if (!files.some((file) => file.startsWith("meta.json"))) await rm(this.dir(id), { recursive: true });
    }
  }

  /** "vagabond" va con "Vagabond" si ya está en la biblioteca. */
  private async known(series: string): Promise<string> {
    const same = (await this.list()).find((manga) => manga.series.toLowerCase() === series.toLowerCase());
    return same?.series ?? series;
  }

  /** La serie que sugiere el archivo; `fallback` si su nombre no dice ninguna. */
  guess(path: string, fallback = ""): Promise<string> {
    return this.known(seriesFrom(titleFrom(path)) || fallback || seriesFromFolder(path));
  }

  async begin(path: string, series = ""): Promise<MangaDraft> {
    const kind = await kindOf(path);
    const id = randomUUID();
    await mkdir(this.dir(id), { recursive: true });
    let images: number | undefined;
    try {
      if (kind === "pdf") await copyFile(path, join(this.dir(id), "manga.pdf"), constants.COPYFILE_FICLONE);
      else images = await extractPages(kind, path, join(this.dir(id), "pages"));
    } catch (error) {
      await rm(this.dir(id), { recursive: true, force: true });
      throw error;
    }
    return { id, title: titleFrom(path), series: await this.known(series.trim()), ...(images && { images }) };
  }

  async finish(draft: MangaDraft, info: MangaInfo, cover: Uint8Array): Promise<Manga> {
    await writeFile(join(this.dir(draft.id), "cover.jpg"), cover);
    const manga: Manga = { ...draft, ...info, addedAt: Date.now(), readAt: 0, lastPage: 0, favorite: false, read: false };
    await this.save(manga);
    return manga;
  }

  /** Solo descarta borradores: nunca un manga ya guardado. */
  async discard(id: string): Promise<void> {
    if (await stat(join(this.dir(id), "meta.json")).catch(() => null)) return;
    await rm(this.dir(id), { recursive: true, force: true });
  }

  /** En cola: dos cambios seguidos no se pisan. */
  private change(id: string, edit: (manga: Manga) => Partial<Manga>): Promise<void> {
    const write = this.writes.then(async () => {
      const manga = await this.meta(id);
      await this.save({ ...manga, ...edit(manga) });
    });
    this.writes = write.catch(() => {});
    return write;
  }

  saveProgress(id: string, page: number): Promise<void> {
    return this.change(id, ({ pageCount, read }) => ({
      lastPage: Math.min(Math.max(1, page), pageCount),
      readAt: Date.now(),
      read: read || page >= pageCount,
    }));
  }

  update(id: string, { favorite, read, series, title }: MangaPatch): Promise<void> {
    return this.change(id, (manga) => ({
      favorite: favorite ?? manga.favorite,
      read: read ?? manga.read,
      series: series?.trim() ?? manga.series,
      title: title?.trim() || manga.title,
      // sin esto, reabrirlo en la última página lo marcaría leído otra vez
      lastPage: read === false && manga.lastPage >= manga.pageCount ? 0 : manga.lastPage,
    }));
  }

  get(id: string): Promise<Manga> {
    return this.meta(id);
  }

  async size(id: string): Promise<number> {
    return (await stat(join(this.dir(id), "manga.pdf"))).size;
  }

  async read(id: string, begin: number, end: number): Promise<Uint8Array> {
    const file = await open(join(this.dir(id), "manga.pdf"), "r");
    try {
      const { buffer, bytesRead } = await file.read(new Uint8Array(end - begin), 0, end - begin, begin);
      return buffer.subarray(0, bytesRead);
    } finally {
      await file.close();
    }
  }
}
