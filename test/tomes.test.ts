import assert from "node:assert/strict";
import { test } from "node:test";
import { nextTome, unfinished } from "../src/renderer/src/tomes.ts";
import type { Manga } from "../src/shared/types.ts";

const tome = (id: string, series: string, extra: Partial<Manga> = {}): Manga => ({
  id, title: `Tomo ${id}`, series, pageCount: 10, aspect: 0.7, wide: [], addedAt: 0, readAt: 0, lastPage: 0, favorite: false, read: false, ...extra,
});

test("el tomo siguiente respeta números y serie", () => {
  const mangas = [tome("10", "Vagabond"), tome("3", "Boruto"), tome("2", "Vagabond"), tome("7", ""), tome("8", "")];
  assert.equal(nextTome(mangas, mangas[2])?.id, "10");
  assert.equal(nextTome(mangas, mangas[0]), undefined);
  assert.equal(nextTome(mangas, mangas[3]), undefined);
});

test("seguir leyendo: el último abierto, ni leído ni sin empezar", () => {
  const mangas = [
    tome("1", "", { lastPage: 10, read: true, readAt: 9 }),
    tome("2", "", { lastPage: 3, readAt: 4 }),
    tome("3", "", { lastPage: 5, readAt: 6 }),
    tome("4", "", { addedAt: 20 }),
  ];
  assert.equal(unfinished(mangas)?.id, "3");
  assert.equal(unfinished([mangas[0], mangas[3]]), undefined);
});
