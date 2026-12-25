import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { createGarden } from "./garden.ts";
import { bakeRelief } from "./relief.ts";

export const Shoji = ({ columns }: { columns: number }) => (
  <span className="shoji" style={{ "--columns": columns } as React.CSSProperties}><i /><b /></span>
);

const Wall = ({ side }: { side: "left" | "right" }) => <div className={`wall wall--${side}`}><Shoji columns={3} /><Shoji columns={3} /></div>;

/** La sala y su jardín. Va detrás de la biblioteca, que es la pared del fondo. */
export function Dojo({ paused, onReady }: { paused: boolean; onReady(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const garden = useRef<ReturnType<typeof createGarden>>(null);
  const reduced = useReducedMotion() ?? false;

  useEffect(() => {
    // armarlo ocupa cerca de un segundo: primero se tienen que ver las puertas
    const timer = setTimeout(() => {
      try {
        bakeRelief();
        garden.current = createGarden(canvas.current!, document.querySelector(".garden")!, reduced);
      } catch (cause) {
        console.error(cause); // sin aceleración gráfica queda el cielo pintado en CSS
      }
      onReady();
    }, 60);
    return () => {
      clearTimeout(timer);
      garden.current?.dispose();
      garden.current = null;
    };
    // una sola vez por sesión
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => garden.current?.pause(paused), [paused]);

  return (
    <div className="dojo" aria-hidden="true">
      <canvas ref={canvas} />
      <div className="room"><div className="ceiling" /><div className="floor" /><Wall side="left" /><Wall side="right" /></div>
    </div>
  );
}
