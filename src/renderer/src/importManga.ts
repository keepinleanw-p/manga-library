import type { Manga } from "../../shared/types.ts";
import { t } from "./lang.ts";
import { analyze, coverJpeg, openPages } from "./pages.ts";

export async function importManga(path: string, series: string, onProgress: (done: number) => void): Promise<Manga> {
  const draft = await window.library.begin(path, series);
  const { id } = draft;
  try {
    const doc = await openPages(draft);
    try {
      const info = await analyze(doc, onProgress);
      return await window.library.finish(id, info, await coverJpeg(doc, info));
    } finally {
      doc.close();
    }
  } catch (error) {
    await window.library.discard(id);
    throw error;
  }
}

export function explain(error: unknown): string {
  const { name, message } = error as Error;
  if (message.includes("NOT_MANGA") || name === "InvalidPDFException") return t.notManga;
  if (message.includes("NO_IMAGES")) return t.noImages;
  if (name === "PasswordException" || message.includes("PASSWORD")) return t.password;
  if (message.includes("ENOSPC")) return t.noSpace;
  console.error(error);
  return t.unreadable;
}
