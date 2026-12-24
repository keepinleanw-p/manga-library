// PDF.js necesita estos archivos para tipografías CJK y escaneos JPEG2000/JBIG2.
import { cpSync } from "node:fs";
for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  cpSync(`node_modules/pdfjs-dist/${dir}`, `src/renderer/public/pdfjs/${dir}`, { recursive: true });
}
