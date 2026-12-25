/** Tiene que coincidir con `--slide-time` de `.doors` en styles.css. */
export const SHUT_MS = 420;

const branches = (() => {
  let seed = 7; // siempre las mismas ramas
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lines: { d: string; width: number }[] = [];
  const leaves: { x: number; y: number; r: number }[] = [];
  const grow = (x: number, y: number, length: number, angle: number, width: number) => {
    const endX = x + Math.cos(angle) * length;
    const endY = y + Math.sin(angle) * length;
    const bend = (random() - 0.5) * length * 0.4;
    lines.push({ d: `M${x} ${y}Q${(x + endX) / 2 + bend} ${(y + endY) / 2} ${endX} ${endY}`, width });
    if (width < 1.6) {
      for (let i = 0; i < 4; i++) {
        const turn = random() * 6.28, far = Math.sqrt(random());
        leaves.push({ x: endX + Math.cos(turn) * far * 18, y: endY + Math.sin(turn) * far * 16, r: 9 * (0.6 + random() * 0.7) });
      }
      return;
    }
    for (let i = random() > 0.7 ? 3 : 2; i > 0; i--) grow(endX, endY, length * (0.66 + random() * 0.2), angle + (random() - 0.5) * 1.5, width * 0.66);
  };
  grow(1200, 60, 190, 2.75, 20);
  grow(0, 560, 170, -0.55, 16);
  return { lines, leaves };
})();

const Door = () => (
  <div className="shoji">
    <i>
      <svg viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice">
        {branches.lines.map(({ d, width }) => <path key={d} d={d} strokeWidth={width} />)}
        {branches.leaves.map(({ x, y, r }) => <circle key={`${x} ${y}`} cx={x} cy={y} r={r} />)}
      </svg>
    </i>
    <b />
    <span className="pull" />
  </div>
);

/** Las dos puertas que tapan la ventana entre la biblioteca y el lector. */
export const Doors = ({ shut, intro }: { shut: boolean; intro: boolean }) => (
  <div className="doors" data-shut={shut || undefined} data-intro={intro || undefined} aria-hidden="true"><Door /><Door /></div>
);
