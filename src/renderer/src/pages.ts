import type { MangaDraft, MangaInfo } from "../../shared/types.ts";
import type { Face } from "./book/faces.ts";
import { openPdf } from "./pdf.ts";

/** Las páginas de un tomo, vengan de un PDF o de imágenes sueltas. Se numeran desde 1. */
export interface Pages {
  count: number;
  size(page: number): Promise<{ width: number; height: number }>;
  /** Dibuja la página sobre el lienzo; lo que sobra se recorta. */
  render(page: number, canvas: HTMLCanvasElement, place: { scale: number; offsetX: number; offsetY: number }): Promise<void>;
  close(): void;
}

const COVER_HEIGHT = 900;

export const openPages = async ({ id, images }: Pick<MangaDraft, "id" | "images">): Promise<Pages> =>
  images ? openImages(id, images) : openPdf(id);

function openImages(id: string, count: number): Pages {
  const recent = new Map<number, Promise<HTMLImageElement>>();
  const load = (page: number) => {
    let image = recent.get(page);
    if (!image) {
      const element = new Image();
      element.crossOrigin = "anonymous";
      element.src = `app://page/${id}/${page}`;
      image = element.decode().then(() => element);
      recent.set(page, image);
      if (recent.size > 4) recent.delete(recent.keys().next().value!);
    }
    return image;
  };
  return {
    count,
    // una imagen rota no frena la importación: al leer se avisa en su lugar
    size: (page) => load(page).then(({ naturalWidth, naturalHeight }) => ({ width: naturalWidth, height: naturalHeight }), () => ({ width: 7, height: 10 })),
    async render(page, canvas, { scale, offsetX, offsetY }) {
      const image = await load(page);
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = "high";
      context.drawImage(image, offsetX, offsetY, image.naturalWidth * scale, image.naturalHeight * scale);
    },
    close: () => recent.clear(),
  };
}

/** Mide todas las páginas para reconocer las dobles escaneadas como una sola. */
export async function analyze(pages: Pages, onProgress: (done: number) => void): Promise<MangaInfo> {
  const aspects: number[] = [];
  const wide: number[] = [];
  for (let page = 1; page <= pages.count; page++) {
    const { width, height } = await pages.size(page);
    const isWide = width > height * 1.05;
    if (isWide) wide.push(page);
    aspects.push(width / height / (isWide ? 2 : 1));
    onProgress(page / pages.count);
  }
  const median = aspects.sort((a, b) => a - b)[aspects.length >> 1];
  return { pageCount: pages.count, wide, aspect: Math.min(1, Math.max(0.5, median)) };
}

/** Dibuja una cara completa, sin deformarla, sobre papel blanco del tamaño del tomo. */
export async function drawFace(pages: Pages, face: NonNullable<Face>, aspect: number, height: number): Promise<HTMLCanvasElement> {
  const size = await pages.size(face.page);
  const canvas = document.createElement("canvas");
  canvas.height = Math.round(height);
  canvas.width = Math.round(height * aspect);
  const faceWidth = face.half ? size.width / 2 : size.width;
  const scale = Math.min(canvas.width / faceWidth, canvas.height / size.height);
  await pages.render(face.page, canvas, {
    scale,
    offsetX: (canvas.width - faceWidth * scale) / 2 - (face.half === "right" ? faceWidth * scale : 0),
    offsetY: (canvas.height - size.height * scale) / 2,
  });
  return canvas;
}

export async function coverJpeg(pages: Pages, { aspect, wide }: MangaInfo): Promise<Uint8Array> {
  const canvas = await drawFace(pages, wide[0] === 1 ? { page: 1, half: "left" } : { page: 1 }, aspect, COVER_HEIGHT);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) throw new Error("No se pudo crear la portada");
  return new Uint8Array(await blob.arrayBuffer());
}
