import type { Lang } from "./texts.ts";

export interface MangaDraft {
  id: string;
  title: string;
  /** "" = sin serie */
  series: string;
  /** cuántas imágenes hay en pages/ si vino de un CBR o CBZ; sin esto es un PDF */
  images?: number;
}

export interface MangaInfo {
  pageCount: number;
  /** ancho / alto de una página suelta */
  aspect: number;
  /** páginas apaisadas (desde 1): contienen una doble página entera */
  wide: number[];
}

export interface Manga extends MangaDraft, MangaInfo {
  addedAt: number;
  readAt: number;
  /** 0 = sin empezar */
  lastPage: number;
  favorite: boolean;
  read: boolean;
}

/** Lo que la persona cambia a mano desde el estante. */
export type MangaPatch = Partial<Pick<Manga, "favorite" | "read" | "series" | "title">>;

export interface LibraryApi {
  /** idioma de las ventanas del sistema */
  setLang(lang: Lang): Promise<void>;
  list(): Promise<Manga[]>;
  pick(): Promise<string[]>;
  pathOf(file: File): string;
  /** `series`: la que se usa si el nombre del archivo no dice ninguna */
  begin(path: string, series: string): Promise<MangaDraft>;
  finish(id: string, info: MangaInfo, cover: Uint8Array): Promise<Manga>;
  discard(id: string): Promise<void>;
  saveProgress(id: string, page: number): Promise<void>;
  update(id: string, patch: MangaPatch): Promise<void>;
  /** false si la persona canceló */
  remove(id: string): Promise<boolean>;
  size(id: string): Promise<number>;
  read(id: string, begin: number, end: number): Promise<Uint8Array>;
}
