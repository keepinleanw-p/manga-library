import { MathUtils } from "three";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";

export const perlin = new ImprovedNoise();
export const fbm = (x: number, y: number, z: number, octaves = 4) => {
  let sum = 0, amp = 0.5;
  for (let i = 0; i < octaves; i++) { sum += amp * perlin.noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; amp *= 0.5; }
  return sum;
};

/** Ruido que se repite sin costura: se muestrea sobre dos círculos. */
export function tileable(u: number, v: number, fx: number, fy: number, octaves: number) {
  const a = u * Math.PI * 2, b = v * Math.PI * 2;
  return fbm(Math.cos(a) * fx + 9, Math.sin(a) * fx + Math.cos(b) * fy, Math.sin(b) * fy + 4, octaves);
}

/** Altura -> luz, horneado en una imagen que el CSS usa como capa. */
function relief(name: string, height: (u: number, v: number) => number, strength: number) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!, image = context.createImageData(size, size);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const slope = h[i] - h[((y + 1) % size) * size + ((x + 1) % size)];
    const light = MathUtils.clamp(slope * strength, -1, 1);
    image.data.set(light > 0 ? [255, 240, 205, light * 150] : [40, 20, 5, -light * 170], i * 4);
  }
  context.putImageData(image, 0, 0);
  document.documentElement.style.setProperty(name, `url(${canvas.toDataURL()})`);
}

/** Relieve de pared y madera. */
export function bakeRelief() {
  relief("--tex-plaster", (u, v) => tileable(u, v, 2.2, 2.2, 5) + 0.5 * tileable(v, u, 9, 9, 2), 1.7);
  relief("--tex-wood", (u, v) => tileable(u, v, 7, 0.35, 4) + 0.12 * Math.sin(tileable(u, v, 1.6, 0.5, 2) * 40), 0.75);
  relief("--tex-wood-h", (u, v) => tileable(v, u, 7, 0.35, 4) + 0.12 * Math.sin(tileable(v, u, 1.6, 0.5, 2) * 40), 0.75);
}
