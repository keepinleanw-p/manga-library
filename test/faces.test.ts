import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFaces, leafCount, pagesAt, turnedFor } from "../src/renderer/src/book/faces.ts";

test("la tapa va sola y 2-3 forman la primera doble, 2 a la derecha", () => {
  const faces = buildFaces({ pageCount: 6, wide: [] });
  assert.deepEqual(pagesAt(faces, 0), [1]);
  assert.deepEqual(pagesAt(faces, 1), [2, 3]);
  assert.deepEqual(pagesAt(faces, 3), [6]);
});

test("una página apaisada siempre cae entera en una doble, con cualquier paridad", () => {
  for (const at of [1, 2, 3, 4, 5]) {
    const faces = buildFaces({ pageCount: 6, wide: [at] });
    const right = faces.findIndex((face) => face?.page === at && face.half === "right");
    assert.equal(right % 2, 1);
    assert.deepEqual(faces[right + 1], { page: at, half: "left" });
  }
});

test("todas las páginas aparecen, las caras son pares y retomar muestra la página", () => {
  for (let pageCount = 1; pageCount < 30; pageCount++) {
    for (const wide of [[], [1], [2, 5], Array.from({ length: pageCount }, (_, i) => i + 1)]) {
      const faces = buildFaces({ pageCount, wide: wide.filter((page) => page <= pageCount) });
      assert.equal(faces.length % 2, 0);
      assert.ok(leafCount(faces) >= 2);
      for (let page = 1; page <= pageCount; page++) {
        const turned = turnedFor(faces, page);
        assert.ok(turned <= leafCount(faces));
        if (page > 1) assert.ok(pagesAt(faces, turned).includes(page));
      }
    }
  }
});
