import * as THREE from "three";
import { t } from "../lang.ts";
import { drawFace, type Pages } from "../pages.ts";
import type { Face } from "./faces.ts";

/** Dibuja de a una las caras pedidas, en orden, y libera las que quedaron lejos. */
export class FaceTextures {
  readonly blank: THREE.Texture;
  private ready = new Map<number, { texture: THREE.Texture; height: number }>();
  private wanted: { index: number; height: number }[] = [];
  private busy = false;
  private disposed = false;
  private doc: Pages | null = null;
  private faces: Face[];
  private aspect: number;
  private anisotropy: number;
  private onReady: () => void;

  constructor(faces: Face[], aspect: number, anisotropy: number, onReady: () => void) {
    this.faces = faces;
    this.aspect = aspect;
    this.anisotropy = anisotropy;
    this.onReady = onReady;
    this.blank = new THREE.DataTexture(new Uint8Array([250, 250, 248, 255]), 1, 1);
    this.blank.colorSpace = THREE.SRGBColorSpace;
    this.blank.needsUpdate = true;
  }

  setDocument(doc: Pages) {
    this.doc = doc;
    void this.work();
  }

  /** Muestra la portada guardada mientras el tomo se abre. */
  setPreview(index: number, image: HTMLImageElement) {
    if (!this.ready.has(index)) this.store(index, new THREE.Texture(image), 0);
  }

  get(index: number): THREE.Texture {
    return this.ready.get(index)?.texture ?? this.blank;
  }

  want(list: { index: number; height: number }[]) {
    this.wanted = list.filter(({ index }) => this.faces[index]);
    const keep = new Set(this.wanted.map(({ index }) => index));
    for (const [index, { texture }] of this.ready) {
      if (keep.has(index)) continue;
      texture.dispose();
      this.ready.delete(index);
    }
    void this.work();
  }

  private store(index: number, texture: THREE.Texture, height: number) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.anisotropy;
    texture.needsUpdate = true;
    this.ready.get(index)?.texture.dispose();
    this.ready.set(index, { texture, height });
    this.onReady();
  }

  private async work() {
    if (this.busy || !this.doc) return;
    this.busy = true;
    while (!this.disposed) {
      const next = this.wanted.find(({ index, height }) => (this.ready.get(index)?.height ?? -1) < height);
      if (!next) break;
      const face = this.faces[next.index]!;
      try {
        const canvas = await drawFace(this.doc, face, this.aspect, next.height);
        if (this.disposed) break;
        if (this.wanted.some(({ index }) => index === next.index)) {
          this.store(next.index, new THREE.CanvasTexture(canvas), next.height);
        }
      } catch (error) {
        if (this.disposed) break;
        console.error(`Página ${face.page}`, error);
        this.store(next.index, new THREE.CanvasTexture(failedPage(face.page, this.aspect)), Infinity);
      }
    }
    this.busy = false;
  }

  dispose() {
    this.disposed = true;
    for (const { texture } of this.ready.values()) texture.dispose();
    this.blank.dispose();
  }
}

export function failedPage(page: number, aspect: number) {
  const canvas = document.createElement("canvas");
  canvas.height = 1000;
  canvas.width = Math.round(1000 * aspect);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#F6F8F7";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#1F2A44";
  context.textAlign = "center";
  context.font = 'bold 26px Inter, sans-serif';
  context.fillText(t.damagedPage(page), canvas.width / 2, 500, canvas.width * 0.85);
  return canvas;
}
