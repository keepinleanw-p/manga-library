import type { ReactNode, RefObject } from "react";
import type { Lang } from "../../shared/texts.ts";
import type { Manga } from "../../shared/types.ts";
import { lang, t } from "./lang.ts";
import logo from "./logo.png";

export type View = "all" | "favorites" | { series: string };

export const inView = (view: View, manga: Manga) =>
  view === "all" || (view === "favorites" ? manga.favorite : manga.series === view.series);

/** Como texto, para `key` y `<option>`. */
export const viewKey = (view: View) => (typeof view === "object" ? `serie:${view.series}` : view);
export const viewFrom = (key: string): View => (key.startsWith("serie:") ? { series: key.slice(6) } : (key as "all" | "favorites"));

export const seriesName = (series: string) => series || t.noSeries;

/** Alfabético, con "Sin serie" al final. */
export const seriesOf = (mangas: Manga[]) =>
  [...new Set(mangas.map((manga) => manga.series))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b, "es", { numeric: true }));

interface Props {
  ref: RefObject<HTMLDialogElement | null>;
  mangas: Manga[];
  view: View;
  onView(view: View): void;
  onLang(lang: Lang): void;
}

// dibujadas: Windows no trae emojis de banderas
const LANGS: { id: Lang; name: string; flag: ReactNode }[] = [
  {
    id: "es",
    name: "Español",
    flag: (
      <svg viewBox="0 0 60 40" aria-hidden="true">
        <path fill="#c60b1e" d="M0 0h60v40H0z" />
        <path fill="#ffc400" d="M0 10h60v20H0z" />
      </svg>
    ),
  },
  {
    id: "en",
    name: "English",
    flag: (
      <svg viewBox="0 0 60 40" aria-hidden="true">
        <path fill="#012169" d="M0 0h60v40H0z" />
        <path stroke="#fff" strokeWidth="8" d="M0 0l60 40M60 0L0 40" />
        <path stroke="#c8102e" strokeWidth="3" d="M0 0l60 40M60 0L0 40" />
        <path stroke="#fff" strokeWidth="13" d="M30 0v40M0 20h60" />
        <path stroke="#c8102e" strokeWidth="8" d="M30 0v40M0 20h60" />
      </svg>
    ),
  },
];

export function Menu({ ref, mangas, view, onView, onLang }: Props) {
  const item = (target: View, label: string) => {
    const current = typeof target === "object" ? typeof view === "object" && view.series === target.series : view === target;
    return (
      <li key={label + (typeof target === "object")}>
        <button
          className="menu__item"
          aria-current={current || undefined}
          onClick={() => {
            onView(target);
            ref.current?.close();
          }}
        >
          <span>{label}</span>
          <span className="menu__count">{mangas.filter((manga) => inView(target, manga)).length}</span>
        </button>
      </li>
    );
  };
  return (
    <dialog ref={ref} className="menu" aria-label={t.menu} onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}>
      <nav className="menu__body">
        <div className="menu__head">
          <img src={logo} alt="" draggable={false} />
          <p>Manga Library</p>
          <button className="icon" onClick={() => ref.current?.close()} aria-label={t.closeMenu}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
          </button>
        </div>
        <ul>
          {item("all", t.library)}
          {item("favorites", t.favorites)}
        </ul>
        {mangas.length > 0 && (
          <>
            <h2>{t.series}</h2>
            <ul>{seriesOf(mangas).map((series) => item({ series }, seriesName(series)))}</ul>
          </>
        )}
        <h2>{t.language}</h2>
        <div className="menu__langs" role="group" aria-label={t.language}>
          {LANGS.map(({ id, name, flag }) => (
            <button key={id} lang={id} aria-pressed={lang === id} onClick={() => onLang(id)}>{flag}{name}</button>
          ))}
        </div>
      </nav>
    </dialog>
  );
}
