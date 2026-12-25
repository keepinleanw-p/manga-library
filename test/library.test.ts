import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { Library, seriesFrom, titleFrom } from "../src/main/library.ts";

let base: string;
let pdf: string;
let library: Library;
const info = { pageCount: 10, aspect: 0.7, wide: [] };

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "manga-test-"));
  pdf = join(base, "Mi_Manga v01 (2020) [X].pdf");
  await writeFile(pdf, "%PDF-1.7 contenido");
  library = new Library(join(base, "library"));
});
afterEach(() => rm(base, { recursive: true }));

test("importa una copia y conserva el original", async () => {
  const draft = await library.begin(pdf);
  assert.equal(draft.title, "Mi Manga v01");
  assert.deepEqual(await library.list(), []);
  await library.finish(draft, info, new Uint8Array([1]));
  assert.equal((await library.list()).length, 1);
  assert.equal(await readFile(pdf, "utf8"), "%PDF-1.7 contenido");
  assert.equal(Buffer.from(await library.read(draft.id, 0, 4)).toString(), "%PDF");
});

test("rechaza archivos que no son mangas sin dejar restos", async () => {
  await writeFile(pdf, "hola");
  await assert.rejects(library.begin(pdf), /NOT_MANGA/);
  assert.deepEqual(await library.list(), []);
});

test("sweep y discard borran borradores, nunca mangas guardados", async () => {
  const kept = await library.begin(pdf);
  await library.finish(kept, info, new Uint8Array([1]));
  await library.begin(pdf);
  await library.sweep();
  await library.discard(kept.id);
  assert.deepEqual(await readdir(join(base, "library")), [kept.id]);
});

test("guarda el último avance aunque lleguen muchos juntos, y lo limita", async () => {
  const draft = await library.begin(pdf);
  await library.finish(draft, info, new Uint8Array([1]));
  await Promise.all([3, 5, 99].map((page) => library.saveProgress(draft.id, page)));
  assert.equal((await library.get(draft.id)).lastPage, 10);
});

test("un manga dañado no oculta a los demás", async () => {
  const [a, b] = [await library.begin(pdf), await library.begin(pdf)];
  await library.finish(a, info, new Uint8Array([1]));
  await library.finish(b, info, new Uint8Array([1]));
  await writeFile(join(library.dir(a.id), "meta.json"), "{");
  assert.deepEqual((await library.list()).map((manga) => manga.id), [b.id]);
});

test("no acepta rutas como identificador", () => {
  assert.throws(() => library.dir("../../x"));
  assert.equal(titleFrom("C:/x/[solo].pdf"), "[solo]");
});

test("saca la serie del nombre del tomo", () => {
  const cases: Record<string, string> = {
    "Vagabond v01": "Vagabond",
    "Vagabond - Tomo 03 - Takezo": "Vagabond",
    "Vagabond Vol. 12": "Vagabond",
    "Vagabond #3": "Vagabond",
    "Boruto - Naruto Next Generations 05": "Boruto - Naruto Next Generations",
    "Eyeshield 21 v03": "Eyeshield 21",
    "20th Century Boys 2": "20th Century Boys",
    "Bleach 5": "Bleach",
    "Akira": "Akira",
    "Tomo 01": "",
    "07": "",
  };
  for (const [title, series] of Object.entries(cases)) assert.equal(seriesFrom(title), series, title);
});

test("sugiere la serie del nombre, después la abierta, después la carpeta", async () => {
  const folder = join(base, "Vagabond");
  await mkdir(folder);
  await writeFile(join(folder, "Tomo 01.pdf"), "%PDF-1.7");
  await writeFile(join(folder, "boruto 02.pdf"), "%PDF-1.7");
  assert.equal(await library.guess(join(folder, "Tomo 01.pdf")), "Vagabond");
  assert.equal(await library.guess(join(folder, "Tomo 01.pdf"), "Boruto"), "Boruto");
  await library.finish(await library.begin(pdf, "Boruto"), info, new Uint8Array([1]));
  assert.equal(await library.guess(join(folder, "boruto 02.pdf"), "Vagabond"), "Boruto");
});

test("la serie elegida al agregar gana, sin duplicar por mayúsculas", async () => {
  const draft = await library.begin(pdf, " Vagabond ");
  assert.equal(draft.series, "Vagabond");
  await library.finish(draft, info, new Uint8Array([1]));
  assert.equal((await library.begin(pdf, "vagabond")).series, "Vagabond");
});

test("favorito, leído y serie se guardan sin pisar el avance", async () => {
  const draft = await library.begin(pdf);
  await library.finish(draft, info, new Uint8Array([1]));
  await Promise.all([
    library.saveProgress(draft.id, 4),
    library.update(draft.id, { favorite: true }),
    library.update(draft.id, { read: true, series: " Otra " }),
  ]);
  const { favorite, read, series, lastPage } = await library.get(draft.id);
  assert.deepEqual({ favorite, read, series, lastPage }, { favorite: true, read: true, series: "Otra", lastPage: 4 });
});

test("cambia el título, nunca a uno vacío", async () => {
  const draft = await library.begin(pdf);
  await library.finish(draft, info, new Uint8Array([1]));
  await library.update(draft.id, { title: " Vagabond 1 " });
  await library.update(draft.id, { title: "  " });
  assert.equal((await library.get(draft.id)).title, "Vagabond 1");
});

test("llegar al final marca leído; desmarcarlo vuelve a empezar", async () => {
  const draft = await library.begin(pdf);
  await library.finish(draft, info, new Uint8Array([1]));
  await library.saveProgress(draft.id, 10);
  assert.equal((await library.get(draft.id)).read, true);
  await library.update(draft.id, { read: false });
  const { read, lastPage } = await library.get(draft.id);
  assert.deepEqual({ read, lastPage }, { read: false, lastPage: 0 });
});

test("abre los tomos guardados por la versión 0.1", async () => {
  const draft = await library.begin(pdf);
  await library.finish(draft, info, new Uint8Array([1]));
  const old = { id: draft.id, title: "Vagabond 02", ...info, addedAt: 1, readAt: 2, lastPage: 10 };
  await writeFile(join(library.dir(draft.id), "meta.json"), JSON.stringify(old));
  assert.deepEqual(await library.get(draft.id), { ...old, favorite: false, read: true, series: "Vagabond" });
});
