import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { Library } from "../src/main/library.ts";
import { rar, zip, type Files } from "./archives.ts";

let base: string;
let library: Library;
beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "manga-test-"));
  library = new Library(join(base, "library"));
});
afterEach(() => rm(base, { recursive: true }));

const files: Files = [
  ["Tomo/p10.jpg", Buffer.from("diez")],
  ["Tomo/p2.PNG", Buffer.from("dos")],
  ["Tomo/p1.webp", Buffer.from("uno")],
  ["Tomo/info.txt", Buffer.from("no es una página")],
  ["__MACOSX/Tomo/._p1.jpg", Buffer.from("basura")],
];

for (const [name, make] of [["zip", zip], ["rar", rar]] as const) {
  test(`${name}: saca solo las imágenes, en orden de lectura`, async () => {
    const path = join(base, "Vagabond 03.cbr"); // la extensión no decide el formato
    await writeFile(path, make(files));
    const draft = await library.begin(path, "Vagabond");
    assert.deepEqual({ ...draft, id: "" }, { id: "", title: "Vagabond 03", series: "Vagabond", images: 3 });
    const pages = join(library.dir(draft.id), "pages");
    assert.deepEqual((await readdir(pages)).sort(), ["1", "2", "3"]);
    assert.deepEqual(await Promise.all(["1", "2", "3"].map((page) => readFile(join(pages, page), "utf8"))), ["uno", "dos", "diez"]);
    const saved = await library.finish(draft, { pageCount: 3, aspect: 0.7, wide: [] }, new Uint8Array([1]));
    assert.equal((await library.get(saved.id)).images, 3);
  });

  test(`${name}: sin imágenes, con contraseña o cortado, avisa y no deja restos`, async () => {
    const path = join(base, "x.cbr");
    const cases: [Buffer, RegExp][] = [
      [make([["leeme.txt", Buffer.from("hola")]]), /NO_IMAGES/],
      [make(files, true), /PASSWORD/],
      [make(files).subarray(0, 60), /./],
    ];
    for (const [data, expected] of cases) {
      await writeFile(path, data);
      await assert.rejects(library.begin(path), expected);
    }
    assert.deepEqual(await readdir(join(base, "library")), []);
  });
}

test("un nombre malicioso no escribe fuera de la carpeta", async () => {
  const path = join(base, "x.cbr");
  await writeFile(path, rar([["../../../fuera.jpg", Buffer.from("x")]]));
  const draft = await library.begin(path).catch(() => null);
  assert.deepEqual((await readdir(base)).sort(), ["library", "x.cbr"]);
  if (draft) assert.deepEqual(await readdir(join(library.dir(draft.id), "pages")), ["1"]);
});
