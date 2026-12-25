import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-ext-500.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-ext-700.css";
import "./styles.css";
import { MotionConfig } from "motion/react";
import { createRoot } from "react-dom/client";
import type { LibraryApi } from "../../shared/types.ts";
import { App } from "./App.tsx";
import { lang, setLang } from "./lang.ts";

declare global {
  interface Window {
    library: LibraryApi;
  }
}

setLang(lang);

createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
);
