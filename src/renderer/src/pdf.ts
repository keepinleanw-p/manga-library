import { getDocument, GlobalWorkerOptions, PDFDataRangeTransport, type PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { Pages } from "./pages.ts";

GlobalWorkerOptions.workerSrc = workerUrl;

const assets = (dir: string) => new URL(`pdfjs/${dir}/`, document.baseURI).href;

/** Pide el PDF por tramos: un tomo escaneado puede pesar cientos de MB. */
class DiskTransport extends PDFDataRangeTransport {
  private id: string;
  private fail: (error: unknown) => void;

  constructor(id: string, length: number, fail: (error: unknown) => void) {
    super(length, null);
    this.id = id;
    this.fail = fail;
  }

  override requestDataRange(begin: number, end: number): void {
    window.library.read(this.id, begin, end).then((chunk) => this.onDataRange(begin, chunk), this.fail);
  }
}

export async function openPdf(id: string): Promise<Pages> {
  const length = await window.library.size(id);
  const { promise: failed, reject } = Promise.withResolvers<never>();
  failed.catch(() => {});
  const task = getDocument({
    range: new DiskTransport(id, length, reject),
    rangeChunkSize: 1 << 20,
    disableAutoFetch: true,
    disableStream: true,
    cMapUrl: assets("cmaps"),
    cMapPacked: true,
    standardFontDataUrl: assets("standard_fonts"),
    wasmUrl: assets("wasm"),
    iccUrl: assets("iccs"),
  });
  try {
    return toPages(await Promise.race([task.promise, failed]));
  } catch (error) {
    void task.destroy();
    throw error;
  }
}

function toPages(doc: PDFDocumentProxy): Pages {
  return {
    count: doc.numPages,
    async size(number) {
      const page = await doc.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      page.cleanup();
      return { width, height };
    },
    async render(number, canvas, place) {
      const page = await doc.getPage(number);
      await page.render({ canvas, viewport: page.getViewport(place) }).promise;
      page.cleanup();
    },
    close: () => void doc.loadingTask.destroy(),
  };
}
