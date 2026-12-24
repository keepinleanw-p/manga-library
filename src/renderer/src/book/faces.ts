import type { MangaInfo } from "../../../shared/types.ts";

/** Una cara impresa. Las hojas se arman de a dos: hoja i = caras 2i (frente) y 2i+1 (dorso). */
export type Face = { page: number; half?: "left" | "right" } | null;

/**
 * Orden japonés: la cara 0 es la tapa. Con t hojas volteadas se ven la cara 2t-1
 * a la derecha (se lee primero) y la 2t a la izquierda.
 */
export function buildFaces({ pageCount, wide }: Pick<MangaInfo, "pageCount" | "wide">): Face[] {
  const isWide = new Set(wide);
  const faces: Face[] = [];
  const spread = (page: number) => {
    // la doble página tiene que empezar a la derecha, o quedaría partida entre dos hojas
    if (faces.length % 2 === 0) faces.push(null);
    faces.push({ page, half: "right" }, { page, half: "left" });
  };

  if (isWide.has(1)) {
    // tapa desplegada: la mitad izquierda es el frente de un tomo japonés
    faces.push({ page: 1, half: "left" });
    spread(1);
  } else {
    faces.push({ page: 1 });
  }
  for (let page = 2; page <= pageCount; page++) {
    if (isWide.has(page)) spread(page);
    else faces.push({ page });
  }
  while (faces.length < 4 || faces.length % 2) faces.push(null);
  return faces;
}

export const leafCount = (faces: Face[]) => faces.length / 2;

/** Páginas visibles con t hojas volteadas, en orden de lectura. */
export function pagesAt(faces: Face[], turned: number): number[] {
  const visible = [faces[2 * turned - 1], faces[2 * turned]];
  return [...new Set(visible.flatMap((face) => (face ? [face.page] : [])))];
}

/** Hojas a voltear para ver una página; nunca 0, para que el tomo se abra. */
export function turnedFor(faces: Face[], page: number): number {
  const index = faces.findLastIndex((face) => face?.page === page);
  return Math.max(1, Math.ceil(index / 2));
}
