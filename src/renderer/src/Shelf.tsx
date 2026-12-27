import { AnimatePresence, motion } from "motion/react";
import type { Manga, MangaPatch } from "../../shared/types.ts";
import { t } from "./lang.ts";
import logo from "./logo.png";
import { inView, seriesName, seriesOf, viewFrom, viewKey, type View } from "./Menu.tsx";
import { byTitle, unfinished } from "./tomes.ts";

export interface Pending {
  key: string;
  name: string;
  done: number;
}

interface Props {
  mangas: Manga[];
  view: View;
  pending: Pending[];
  errors: string[];
  /** detrás de las puertas o del lector */
  inert: boolean;
  onDismissErrors(): void;
  onPick(): void;
  onMenu(): void;
  onView(view: View): void;
  onOpen(manga: Manga): void;
  onUpdate(id: string, patch: MangaPatch): void;
  /** `whole`: la serie entera, no un tomo */
  onEdit(mangas: Manga[], whole: boolean): void;
  onRemove(id: string): void;
}

export const coverUrl = (id: string) => `app://cover/${id}`;

function progressText({ lastPage, pageCount, read }: Manga) {
  if (read) return t.read;
  if (!lastPage) return t.pageCount(pageCount);
  return t.pageOf(lastPage, pageCount);
}

export function Shelf({ mangas, view, pending, errors, inert, onDismissErrors, onPick, onMenu, onView, onOpen, onUpdate, onEdit, onRemove }: Props) {
  const empty = !mangas.length && !pending.length;
  const series = typeof view === "object" ? view.series : undefined;
  const shown = mangas.filter((manga) => inView(view, manga));
  // dentro de una serie, en orden de tomo; en el resto, lo último leído primero
  if (series !== undefined) shown.sort(byTitle);
  const resume = view === "all" ? unfinished(mangas) : undefined;
  return (
    <main className="library" inert={inert}>
      <header className="library__head">
        <button className="icon" onClick={onMenu} aria-label={t.openMenu} aria-haspopup="dialog">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
        </button>
        <h1><img src={logo} alt="" draggable={false} />Manga Library</h1>
        {view !== "all" && <h2>{series !== undefined ? seriesName(series) : t.favorites}</h2>}
        {!empty && (
          <>
            <p hidden={!shown.length}>{t.tomes(shown.length)}</p>
            {series !== undefined && (
              <button className="button button--quiet" onClick={() => onEdit(shown, true)}>{series ? t.rename : t.setSeries}</button>
            )}
            <select className="field" aria-label={t.filter} value={viewKey(view)} onChange={(event) => onView(viewFrom(event.target.value))}>
              <option value="all">{t.allMangas}</option>
              <option value="favorites">{t.favorites}</option>
              {seriesOf(mangas).map((name) => <option key={name} value={viewKey({ series: name })}>{seriesName(name)}</option>)}
            </select>
            <button className="button" onClick={onPick}>{t.addTitle}</button>
          </>
        )}
      </header>

      {errors.length > 0 && (
        <div className="errors" role="alert">
          <ul>{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
          <button className="button button--quiet" onClick={onDismissErrors}>{t.gotIt}</button>
        </div>
      )}

      <div className="library__wall">
        <div className="garden">
          <div className="garden__rail" />
          {resume && (
            <button className="scroll" onClick={() => onOpen(resume)}>
              <span>
                <img src={coverUrl(resume.id)} alt="" draggable={false} />
                <strong>{t.resume}</strong>
                <span className="scroll__title">{resume.series && !resume.title.startsWith(resume.series) ? `${resume.series}, ${resume.title}` : resume.title}</span>
                <span>{progressText(resume)}</span>
              </span>
            </button>
          )}
        </div>
        <ul key={viewKey(view)} className="shelves" data-empty={empty || undefined}>
          <AnimatePresence initial={false}>
            {pending.map(({ key, name, done }) => (
              <li key={key} className="tome">
                <div className="tome__stand">
                  <div className="ghost" role="progressbar" aria-label={t.adding(name)} aria-valuenow={Math.round(done * 100)}>
                    <span style={{ transform: `scaleY(${done})` }} />
                  </div>
                </div>
                <div className="plate">
                  <p className="plate__title">{name}</p>
                  <p>{done ? t.addingPercent(Math.round(done * 100)) : t.waiting}</p>
                </div>
              </li>
            ))}
            {shown.map((manga) => (
              <motion.li
                key={manga.id}
                className="tome"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <button id={`manga-${manga.id}`} className="tome__stand" onClick={() => onOpen(manga)} aria-label={`${t.readTome(manga.title)}. ${progressText(manga)}`}>
                  <span className="tome__book" style={{ aspectRatio: manga.aspect }}>
                    <img src={coverUrl(manga.id)} alt="" draggable={false} />
                    {manga.read ? (
                      <span className="stamp" title={t.read}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l5 5L19.5 7" /></svg></span>
                    ) : manga.lastPage > 0 && (
                      <span className="ribbon" style={{ height: `${Math.max(12, (manga.lastPage / manga.pageCount) * 100)}%` }} />
                    )}
                  </span>
                </button>
                <div className="plate">
                  <p className="plate__title" title={manga.title}>{manga.title}</p>
                  <p>{progressText(manga)}</p>
                  <div className="plate__actions">
                    <button className="icon" aria-pressed={manga.favorite} onClick={() => onUpdate(manga.id, { favorite: !manga.favorite })} aria-label={t.favoriteTome(manga.title)} title={manga.favorite ? t.favoriteOff : t.favoriteOn}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C6 16 3 12.7 3 8.9A4.9 4.9 0 0 1 12 6.2a4.9 4.9 0 0 1 9 2.7c0 3.800-3 7.100-9 11.600z" /></svg>
                    </button>
                    <button className="icon" aria-pressed={manga.read} onClick={() => onUpdate(manga.id, { read: !manga.read })} aria-label={t.readMark(manga.title)} title={manga.read ? t.readOff : t.readOn}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M8 12.3l2.800 2.800L16 9.500" /></svg>
                    </button>
                    <button className="icon plate__more" onClick={() => onEdit([manga], false)} aria-label={t.editTome(manga.title)} title={t.edit}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z" /></svg>
                    </button>
                    <button className="icon plate__more" onClick={() => onRemove(manga.id)} aria-label={t.removeTome(manga.title)} title={t.remove}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13" /></svg>
                    </button>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
          {!empty && view === "favorites" && !shown.length && (
            <li className="welcome">
              <h2>{t.noFavorites}</h2>
              <p>{t.noFavoritesHelp}</p>
            </li>
          )}
          {empty && (
            <li className="welcome">
              <h2>{t.welcome}</h2>
              <p>{t.welcomeHelp}</p>
              <button className="button" onClick={onPick}>{t.addTitle}</button>
            </li>
          )}
        </ul>
      </div>
    </main>
  );
}
