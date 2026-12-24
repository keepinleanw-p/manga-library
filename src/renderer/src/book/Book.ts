import { animate } from "motion";
import * as THREE from "three";
import type { MangaInfo } from "../../../shared/types.ts";
import type { Pages } from "../pages.ts";
import { FaceTextures } from "./FaceTextures.ts";
import { buildFaces, leafCount, pagesAt, turnedFor, type Face } from "./faces.ts";
import { pageGeometry, slabGeometry, spineGeometry, type Side } from "./geometry.ts";
import { createPageMesh } from "./PageMesh.ts";

const PAGE_H = 1.42;
const BOARD = 0.02;
const GAP = 0.004;
const POOL = 5;
const FOV = 18;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const MAX_ZOOM = 4;
const EDGE = 0xeae7de;

const { clamp, lerp } = THREE.MathUtils;

interface Options {
  canvas: HTMLCanvasElement;
  info: MangaInfo;
  cover: HTMLImageElement;
  startPage: number;
  reducedMotion: boolean;
  onTurn(turned: number): void;
  onZoom(zoom: number): void;
}

/**
 * El tomo completo. Todo sale de dos números:
 *  - `turned`: hojas volteadas (0 = cerrado por la tapa, `leaves` = cerrado por atrás)
 *  - `opened`: cuánto se abrió la tapa al sacarlo del estante
 */
export class Book {
  readonly faces: Face[];
  readonly leaves: number;
  private target: number;
  private turned: number;
  private opened = 0;
  private zoom = 1;
  private pan = new THREE.Vector2();

  private options: Options;
  private width: number;
  private pagesT: number;
  private total: number;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40);
  private textures: FaceTextures;
  private body = new THREE.Group();
  private left: ReturnType<Book["createHalf"]>;
  private right: ReturnType<Book["createHalf"]>;
  private spine: THREE.Mesh;
  private pool: ReturnType<typeof createPageMesh>[];
  private motion: { stop(): void } | null = null;
  private frame = 0;
  private events = new AbortController();
  private observer: ResizeObserver;

  constructor(options: Options) {
    this.options = options;
    const { canvas, info, cover } = options;
    this.faces = buildFaces(info);
    this.leaves = leafCount(this.faces);
    this.turned = this.target = turnedFor(this.faces, Math.max(1, options.startPage));
    this.width = PAGE_H * info.aspect;
    this.pagesT = clamp(this.leaves * 0.0011, 0.012, 0.13);
    this.total = 2 * BOARD + this.pagesT + (POOL + 1) * GAP;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.camera.up.set(0, 0, -1);

    this.textures = new FaceTextures(
      this.faces,
      info.aspect,
      this.renderer.capabilities.getMaxAnisotropy(),
      this.invalidate,
    );
    this.textures.setPreview(0, cover);

    const cloth = new THREE.MeshLambertMaterial({ color: averageColor(cover), side: THREE.DoubleSide });
    this.left = this.createHalf(-1, cloth);
    this.right = this.createHalf(1, cloth);
    if (!this.faces.at(-1)) this.left.outer.material.color.copy(cloth.color); // sin contratapa en el archivo
    this.spine = new THREE.Mesh(spineGeometry(PAGE_H + 0.03), cloth);
    this.spine.position.y = this.total / 2;
    this.spine.castShadow = true;
    this.pool = Array.from({ length: POOL }, () => createPageMesh(this.width, PAGE_H, this.textures.blank));
    this.body.add(this.left.pivot, this.right.pivot, this.spine);

    const desk = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ color: 0x1f2a44, opacity: 0.2 }));
    desk.rotation.x = -Math.PI / 2;
    desk.receiveShadow = true;
    this.scene.add(desk, this.body, ...this.createLights());

    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas.parentElement!);
    this.resize();
    this.listen();
  }

  // --- construcción -------------------------------------------------------

  /** Media encuadernación abierta sobre la mesa: tapa dura + taco de páginas. */
  private createHalf(side: Side, cloth: THREE.Material) {
    const coverW = this.width + 0.015;
    const coverH = PAGE_H + 0.03;
    const pivot = new THREE.Group();
    const stack = new THREE.Group();
    pivot.position.y = this.total / 2; // gira por la mitad del lomo: así cae justo sobre el otro taco
    stack.position.y = -this.total / 2;
    pivot.add(stack);

    const board = new THREE.Mesh(slabGeometry(coverW, BOARD, coverH, side), cloth);
    const skin = () => new THREE.MeshLambertMaterial({ map: this.textures.blank });
    const inner = new THREE.Mesh(pageGeometry(coverW, coverH, side), skin());
    inner.position.y = BOARD + 0.001;

    const outerGeometry = pageGeometry(coverW, coverH, side);
    const uv = outerGeometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // se ve desde abajo
    const outer = new THREE.Mesh(outerGeometry, skin());
    outer.material.side = THREE.BackSide;
    outer.position.y = -0.001;

    const block = new THREE.Mesh(
      slabGeometry(this.width, 1, PAGE_H, side),
      new THREE.MeshLambertMaterial({ color: EDGE }),
    );
    block.position.y = BOARD;
    for (const mesh of [board, inner, outer, block]) mesh.receiveShadow = true;
    board.castShadow = block.castShadow = true;
    stack.add(board, inner, outer, block);
    return { pivot, stack, inner, outer, block };
  }

  /** Calibradas para que el papel blanco se vea blanco: suman ≈ π sobre una página plana. */
  private createLights() {
    const ambient = new THREE.AmbientLight(0xffffff, Math.PI * 0.7);
    const key = new THREE.DirectionalLight(0xffffff, Math.PI * 0.36);
    key.position.set(-1.6, 5, -2.4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 12 });
    key.shadow.bias = -0.0007; // sin normalBias: en el dorso de las hojas empuja al revés y las oscurece
    key.shadow.radius = 5;
    key.shadow.intensity = 0.7;
    return [ambient, key];
  }

  // --- estado → escena ----------------------------------------------------

  private layout() {
    const { leaves, turned, opened, total, left, right } = this;
    const start = Math.min(turned, 1) * opened;
    const end = Math.max(0, turned - (leaves - 1));
    const read = leaves > 2 ? clamp((turned - 1) / (leaves - 2), 0, 1) : 0;

    right.pivot.rotation.z = Math.PI * (1 - start);
    left.pivot.rotation.z = -Math.PI * end;
    this.body.position.x = (this.width / 2) * (1 - start - end);

    const leftT = this.pagesT * (1 - read);
    const rightT = this.pagesT * read;
    for (const [half, thickness] of [[left, leftT], [right, rightT]] as const) {
      half.block.visible = thickness > 0.0005;
      half.block.scale.y = Math.max(thickness, 0.0001);
    }
    // abierto, las dos páginas quedan a la misma altura: si no, la perspectiva parte los dibujos a doble página
    const level = Math.max(leftT, rightT);
    const leftLift = (level - leftT) * (start - end);
    const rightLift = (level - rightT) * (start - end);
    left.stack.position.y = leftLift - total / 2;
    right.stack.position.y = rightLift - total / 2;

    const bulge = (1 - start - end) * total * 0.45;
    this.spine.visible = Math.abs(bulge) > 0.001;
    this.spine.scale.set(-bulge, total / 2, 1);

    const current = Math.floor(turned);
    for (let index = current - 2; index <= current + 2; index++) {
      const page = this.pool[((index % POOL) + POOL) % POOL];
      page.mesh.visible = index > 0 && index < leaves - 1; // la primera y la última son las tapas
      if (!page.mesh.visible) continue;
      const progress = clamp(turned - index, 0, 1);
      const parent = progress === 0 ? left.stack : progress === 1 ? right.stack : this.body;
      if (page.mesh.parent !== parent) parent.add(page.mesh);
      const leftY = BOARD + leftT + GAP * (POOL - Math.max(0, index - turned));
      const rightY = BOARD + rightT + GAP * (POOL - Math.max(0, turned - 1 - index));
      page.setTurn(progress);
      const inFlight = progress > 0 && progress < 1;
      const y = lerp(leftY + (inFlight ? leftLift : 0), rightY + (inFlight ? rightLift : 0), progress);
      page.mesh.position.y = y + Math.sin(Math.PI * progress) * GAP * 4;
      page.setFaces(this.textures.get(2 * index), this.textures.get(2 * index + 1));
    }

    right.outer.material.map = this.textures.get(0);
    right.inner.material.map = this.textures.get(1);
    left.inner.material.map = this.textures.get(2 * leaves - 2);
    left.outer.material.map = this.textures.get(2 * leaves - 1);

    // la cámara solo se inclina mientras la tapa está en el aire; en reposo mira de frente
    const tilt = (Math.sin(Math.PI * start) + Math.sin(Math.PI * end)) * 0.42;
    const distance = this.distance / this.zoom;
    this.camera.position.set(this.pan.x, total + distance * Math.cos(tilt), this.pan.y + distance * Math.sin(tilt));
    this.camera.lookAt(this.pan.x, total, this.pan.y);
  }

  private get distance() {
    const fitHeight = (PAGE_H * 1.07) / 2 / TAN;
    const fitWidth = (this.width * 1.05) / TAN / this.camera.aspect;
    return Math.max(fitHeight, fitWidth);
  }

  private get worldPerPixel() {
    return (2 * TAN * this.distance) / this.zoom / this.options.canvas.clientHeight;
  }

  private invalidate = () => {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.layout();
      this.renderer.render(this.scene, this.camera);
    });
  };

  private resize = () => {
    const { clientWidth, clientHeight } = this.options.canvas.parentElement!;
    if (!clientWidth || !clientHeight) return;
    this.renderer.setSize(clientWidth, clientHeight);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    this.clampPan();
    this.requestTextures();
    this.invalidate();
  };

  private requestTextures() {
    const t = this.target;
    const pixels = (PAGE_H / this.worldPerPixel) * this.renderer.getPixelRatio();
    // de a pasos, para no redibujar por cada píxel de cambio de tamaño
    const sharp = clamp(Math.ceil(pixels / 400) * 400, 800, 4000);
    const normal = Math.min(sharp, 2000);
    const visible = [2 * t - 1, 2 * t];
    const near = [2 * t + 1, 2 * t + 2, 2 * t - 2, 2 * t - 3, 2 * t + 3, 2 * t + 4, 0];
    this.textures.want([
      ...visible.map((index) => ({ index, height: sharp })),
      ...near.filter((index) => !visible.includes(index)).map((index) => ({ index, height: normal })),
    ]);
  }

  // --- API ----------------------------------------------------------------

  setDocument(doc: Pages) {
    this.textures.setDocument(doc);
  }

  /** Rectángulo que ocupa el tomo cerrado, en píxeles del canvas. */
  closedRect() {
    const { clientWidth, clientHeight } = this.options.canvas;
    // la cámara apunta a la altura de la tapa, así que ahí la escala es exacta
    const height = (PAGE_H + 0.03) / this.worldPerPixel;
    const width = (this.width + 0.015) / this.worldPerPixel;
    return { left: (clientWidth - width) / 2, top: (clientHeight - height) / 2, width, height };
  }

  open() {
    return this.animateOpened(1, 0.9);
  }

  async close() {
    this.motion?.stop();
    this.turned = this.target = clamp(this.target, 1, this.leaves - 1);
    this.setZoom(1);
    await this.animateOpened(0, 0.4);
  }

  private async animateOpened(to: number, duration: number) {
    const set = (value: number) => {
      this.opened = value;
      this.invalidate();
    };
    if (this.options.reducedMotion) return set(to);
    await animate(this.opened, to, { duration, ease: [0.65, 0, 0.2, 1], onUpdate: set });
  }

  pages() {
    return pagesAt(this.faces, this.target);
  }

  next = () => this.goTo(this.target + 1);
  previous = () => this.goTo(this.target - 1);
  goToPage(page: number) {
    this.goTo(page <= 1 ? 0 : turnedFor(this.faces, page));
  }

  goTo(leaf: number, velocity = 0) {
    const to = clamp(leaf, 0, this.leaves);
    const changed = to !== this.target;
    this.target = to;
    // un salto largo no pasa por todas las hojas: voltea una sola hasta el destino
    if (Math.abs(to - this.turned) > 2) this.turned = to - Math.sign(to - this.turned);
    this.requestTextures();
    this.motion?.stop();
    if (this.options.reducedMotion) {
      this.turned = to;
      this.invalidate();
    } else {
      this.motion = animate(this.turned, to, {
        type: "spring",
        visualDuration: 0.5,
        bounce: 0,
        velocity,
        onUpdate: (value) => {
          this.turned = clamp(value, 0, this.leaves);
          this.invalidate();
        },
      });
    }
    if (changed) this.options.onTurn(to);
  }

  setZoom(zoom: number, focus = new THREE.Vector2()) {
    const next = clamp(zoom, 1, MAX_ZOOM);
    if (next === this.zoom) return;
    // el punto bajo el cursor se queda quieto
    const before = this.worldPerPixel;
    this.zoom = next;
    this.pan.addScaledVector(focus, before - this.worldPerPixel);
    this.clampPan();
    this.requestTextures();
    this.invalidate();
    this.options.onZoom(next);
  }

  zoomBy(factor: number) {
    this.setZoom(this.zoom * factor);
  }

  private clampPan() {
    const halfH = TAN * (this.distance / this.zoom);
    const halfW = halfH * this.camera.aspect;
    const maxX = Math.max(0, this.width * 1.04 - halfW);
    const maxY = Math.max(0, (PAGE_H / 2) * 1.04 - halfH);
    this.pan.set(clamp(this.pan.x, -maxX, maxX), clamp(this.pan.y, -maxY, maxY));
  }

  // --- puntero ------------------------------------------------------------

  private listen() {
    const { canvas } = this.options;
    const { signal } = this.events;
    let drag: { id: number; x: number; y: number; direction: number; base: number; moved: boolean; samples: [number, number][] } | null = null;

    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      if (this.opened < 1) return;
      const box = canvas.getBoundingClientRect();
      const focus = new THREE.Vector2(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
      this.setZoom(this.zoom * Math.exp(-event.deltaY * 0.0015), focus);
    }, { signal, passive: false });

    canvas.addEventListener("pointerdown", (event) => {
      if (drag || event.button !== 0 || this.opened < 1) return;
      canvas.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, direction: 0, base: this.target, moved: false, samples: [] };
    }, { signal });

    canvas.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      if (!drag.moved && Math.hypot(dx, event.clientY - drag.y) < 6) return;

      if (this.zoom > 1) {
        drag.moved = true;
        this.pan.x -= (event.clientX - drag.x) * this.worldPerPixel;
        this.pan.y -= (event.clientY - drag.y) * this.worldPerPixel;
        [drag.x, drag.y] = [event.clientX, event.clientY];
        this.clampPan();
        this.invalidate();
        return;
      }

      if (!drag.moved) {
        drag.moved = true;
        this.motion?.stop();
        drag.direction = Math.sign(dx) || 1; // hacia la derecha = avanzar
        drag.base = this.target;
      }
      // el canto de la hoja sigue al puntero 1:1 sobre la mesa
      const travel = Math.max(0, dx * drag.direction) * this.worldPerPixel;
      const progress = Math.acos(clamp(1 - travel / this.width, -1, 1)) / Math.PI;
      this.turned = clamp(drag.base + drag.direction * progress, 0, this.leaves);
      drag.samples = [...drag.samples.slice(-4), [event.timeStamp, this.turned]];
      this.invalidate();
    }, { signal });

    const finish = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;
      const { moved, direction, base, samples } = drag;
      drag = null;
      if (this.zoom > 1) return;
      if (event.type === "pointercancel") return this.goTo(base);
      if (!moved) {
        const box = canvas.getBoundingClientRect();
        const side = event.clientX - box.left - box.width / 2;
        // cerrado, tocar el tomo lo abre desde cualquiera de sus mitades
        if (this.target === 0) this.next();
        else if (this.target === this.leaves) this.previous();
        else if (side < 0) this.next();
        else this.previous();
        return;
      }
      const first = samples[0];
      const last = samples.at(-1);
      const fresh = first && last && event.timeStamp - last[0] < 80 && last[0] > first[0];
      const velocity = fresh ? ((last[1] - first[1]) / (last[0] - first[0])) * 1000 : 0;
      const progress = Math.abs(this.turned - base);
      const forward = velocity * direction;
      const turns = forward > 0.8 || (forward > -0.8 && progress > 0.4);
      this.goTo(turns ? base + direction : base, velocity);
    };
    canvas.addEventListener("pointerup", finish, { signal });
    canvas.addEventListener("pointercancel", finish, { signal });
  }

  dispose() {
    this.events.abort();
    this.observer.disconnect();
    this.motion?.stop();
    cancelAnimationFrame(this.frame);
    this.frame = -1; // ninguna animación pendiente vuelve a dibujar
    this.textures.dispose();
    for (const page of this.pool) this.scene.add(page.mesh);
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      object.material.dispose();
      object.customDepthMaterial?.dispose();
    });
    this.renderer.dispose();
  }
}

/** Color promedio de la portada, para el lomo y el cartón. */
function averageColor(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}
