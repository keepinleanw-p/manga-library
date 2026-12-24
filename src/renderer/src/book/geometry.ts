/**
 * Geometrías del libro, espejadas respecto de Beyond the Frame.
 *
 * El lomo es el eje Z en x = 0. Lo que falta leer está en -x y, al voltear una
 * hoja sobre Z (0 → -π), pasa a +x. Visto desde arriba, u crece hacia la derecha.
 */
import * as THREE from "three";

/** Lado del lomo sobre el que descansa una pieza: -1 izquierda, 1 derecha. */
export type Side = -1 | 1;

export function pageGeometry(width: number, height: number, side: Side, segmentsX = 1, segmentsZ = 1) {
  const geometry = new THREE.PlaneGeometry(width, height, segmentsX, segmentsZ);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((side * width) / 2, 0, 0);
  return geometry;
}

/** Caja apoyada en y = 0. */
export function slabGeometry(width: number, thickness: number, depth: number, side: Side) {
  const geometry = new THREE.BoxGeometry(width, thickness, depth);
  geometry.translate((side * width) / 2, thickness / 2, 0);
  return geometry;
}

/** Media caña de radio 1 abombada hacia -x. */
export function spineGeometry(depth: number) {
  const geometry = new THREE.CylinderGeometry(1, 1, depth, 24, 1, true, Math.PI, Math.PI);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}
