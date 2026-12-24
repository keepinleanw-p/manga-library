import { texts, type Lang } from "../../shared/texts.ts";

export let lang: Lang = localStorage.getItem("lang") === "en" ? "en" : "es";
/** Textos del idioma actual. Leer siempre al dibujar: cambia con setLang. */
export let t = texts[lang];

/** Quien llama vuelve a dibujar la app. */
export function setLang(next: Lang) {
  lang = next;
  t = texts[next];
  localStorage.setItem("lang", next);
  document.documentElement.lang = next;
  void window.library.setLang(next);
}
