import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { setImmediate } from "node:timers/promises";
import { createExtractorFromFile } from "node-unrar-js";
import { type Entry, openPromise } from "yauzl";

const isPage = (name: string) =>
  /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(name) && !/(^|[\\/])(__MACOSX[\\/]|\.)/.test(name);
/** "p2.jpg" antes que "p10.jpg" */
const inOrder = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

/**
 * Saca las imágenes a `target` con los nombres 1, 2, 3… en orden de lectura.
 * Nunca usa los nombres del archivo: podrían apuntar fuera de la carpeta.
 */
export async function extractPages(kind: "zip" | "rar", path: string, target: string): Promise<number> {
  await mkdir(target, { recursive: true });
  const count = await (kind === "zip" ? unzip(path, target) : unrar(path, target));
  if (!count) throw new Error("NO_IMAGES");
  return count;
}

async function unzip(path: string, target: string): Promise<number> {
  const zip = await openPromise(path, { autoClose: false });
  try {
    const pages: Entry[] = [];
    for await (const entry of zip.eachEntry()) if (isPage(entry.fileName)) pages.push(entry);
    if (pages.some((entry) => entry.isEncrypted())) throw new Error("PASSWORD");
    pages.sort((a, b) => inOrder(a.fileName, b.fileName));
    for (const [index, entry] of pages.entries()) {
      await pipeline(await zip.openReadStreamPromise(entry), createWriteStream(join(target, String(index + 1))));
    }
    return pages.length;
  } finally {
    zip.close();
  }
}

async function unrar(path: string, target: string): Promise<number> {
  let order = new Map<string, string>();
  try {
    const rar = await createExtractorFromFile({ filepath: path, targetPath: target, filenameTransform: (name) => order.get(name)! });
    const pages = [...rar.getFileList().fileHeaders].filter(({ name, flags }) => !flags.directory && isPage(name));
    if (pages.some(({ flags }) => flags.encrypted)) throw new Error("PASSWORD");
    order = new Map(pages.map(({ name }) => name).sort(inOrder).map((name, index) => [name, String(index + 1)]));
    // cada archivo se extrae al pedirlo y sin ceder: la pausa mantiene viva la ventana
    for (const _ of rar.extract({ files: ({ name }) => order.has(name) }).files) await setImmediate();
    return order.size;
  } catch (error) {
    if ((error as { reason?: string }).reason === "ERAR_MISSING_PASSWORD") throw new Error("PASSWORD");
    throw error;
  }
}
