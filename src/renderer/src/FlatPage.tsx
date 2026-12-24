import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { failedPage } from "./book/FaceTextures.ts";
import { drawFace, type Pages } from "./pages.ts";

interface Props {
  doc: Pages;
  page: number;
  zoom: number;
  label: string;
  onZoomBy(factor: number): void;
  onNext(): void;
  onPrevious(): void;
}

/** La página sola, entera y sin libro alrededor. Mismos gestos que el tomo 3D. */
export function FlatPage({ doc, page, zoom, label, onZoomBy, onNext, onPrevious }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(new Map<string, Promise<HTMLCanvasElement>>());
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [aspect, setAspect] = useState(0);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setStage({ width: contentRect.width, height: contentRect.height }));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!stage.width || !stage.height) return;
    let live = true;
    const keep = new Set<string>();
    const draw = async (number: number) => {
      // ilegible: con cualquier proporción, drawFace falla abajo y se muestra el aviso
      const { width, height } = await doc.size(number).catch(() => ({ width: 0.7, height: 1 }));
      const own = width / height;
      const pixels = Math.min(stage.height, stage.width / own) * zoom * Math.min(devicePixelRatio, 2);
      const key = `${number}@${Math.round(Math.min(pixels, 4000))}`;
      keep.add(key);
      if (!drawn.current.has(key)) {
        drawn.current.set(key, drawFace(doc, { page: number }, own, Math.min(pixels, 4000)).catch((error) => {
          console.error(`Página ${number}`, error);
          return failedPage(number, own);
        }));
      }
      return { own, image: await drawn.current.get(key)! };
    };
    // la espera evita dibujar cada paso intermedio del zoom o de una tecla apretada
    const timer = setTimeout(async () => {
      try {
        const { own, image } = await draw(page);
        if (!live) return;
        const target = canvas.current!;
        target.width = image.width;
        target.height = image.height;
        target.getContext("2d")!.drawImage(image, 0, 0);
        target.dataset.page = String(page);
        setAspect(own);
        for (const near of [page + 1, page - 1]) if (live && near >= 1 && near <= doc.count) await draw(near);
        if (live) for (const key of drawn.current.keys()) if (!keep.has(key)) drawn.current.delete(key);
      } catch (error) {
        if (live) console.error(error); // si no, el tomo se cerró al salir
      }
    }, 40);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [doc, page, stage, zoom]);

  // el punto bajo el cursor se queda quieto al acercar
  const focus = useRef<{ x: number; y: number } | null>(null);
  const before = useRef(zoom);
  useLayoutEffect(() => {
    const element = box.current!;
    const { x, y } = focus.current ?? { x: element.clientWidth / 2, y: element.clientHeight / 2 };
    const ratio = zoom / before.current;
    element.scrollTo((element.scrollLeft + x) * ratio - x, (element.scrollTop + y) * ratio - y);
    before.current = zoom;
    focus.current = null;
  }, [zoom]);

  // con zoom, cada página empieza arriba a la derecha, donde empieza la lectura
  useLayoutEffect(() => {
    box.current!.scrollTo(box.current!.scrollWidth, 0);
  }, [page]);

  const drag = useRef<{ startX: number; startY: number; x: number; y: number; moved: boolean } | null>(null);
  const height = aspect ? Math.min(stage.height, stage.width / aspect) * zoom : 0;

  return (
    <div
      ref={box}
      className="flat"
      onWheel={(event) => {
        const { left, top } = event.currentTarget.getBoundingClientRect();
        focus.current = { x: event.clientX - left, y: event.clientY - top };
        onZoomBy(Math.exp(-event.deltaY * 0.0015));
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false };
      }}
      onPointerMove={(event) => {
        const from = drag.current;
        if (!from) return;
        from.moved ||= Math.hypot(event.clientX - from.startX, event.clientY - from.startY) >= 6;
        if (!from.moved) return;
        event.currentTarget.scrollBy(from.x - event.clientX, from.y - event.clientY);
        [from.x, from.y] = [event.clientX, event.clientY];
      }}
      onPointerCancel={() => (drag.current = null)}
      onPointerUp={(event) => {
        const from = drag.current;
        drag.current = null;
        if (!from || zoom > 1) return;
        const { left, width } = event.currentTarget.getBoundingClientRect();
        const travel = event.clientX - from.startX;
        if (from.moved && Math.abs(travel) < 40) return;
        if (from.moved ? travel > 0 : event.clientX < left + width / 2) onNext();
        else onPrevious();
      }}
    >
      <canvas ref={canvas} role="img" aria-label={label} style={{ height, width: height * aspect }} />
    </div>
  );
}
