import type { Manga } from "../../shared/types.ts";

/** "Tomo 2" antes que "Tomo 10". */
export const byTitle = (a: Manga, b: Manga) => a.title.localeCompare(b.title, "es", { numeric: true });

/** El que sigue en la misma serie. Sin serie no hay orden que seguir. */
export function nextTome(mangas: Manga[], manga: Manga): Manga | undefined {
  if (!manga.series) return undefined;
  const tomes = mangas.filter(({ series }) => series === manga.series).sort(byTitle);
  return tomes[tomes.findIndex(({ id }) => id === manga.id) + 1];
}

/** El último abierto que quedó sin terminar. */
export const unfinished = (mangas: Manga[]): Manga | undefined =>
  mangas.filter(({ read, lastPage }) => !read && lastPage > 0).sort((a, b) => b.readAt - a.readAt)[0];
