import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Manga } from "../../shared/types.ts";
import { Book } from "./book/Book.ts";
import { FlatPage } from "./FlatPage.tsx";
import { explain } from "./importManga.ts";
import { t } from "./lang.ts";
import { openPages, type Pages } from "./pages.ts";
import { coverUrl } from "./Shelf.tsx";

const MAX_ZOOM = 4;

/** `closed`: el tomo ya se cerró y la portada plana toma su lugar para volver al estante. */
type Phase = "entering" | "reading" | "leaving" | "closed";

interface Props {
  manga: Manga;
  /** tomo siguiente de la serie, si hay */
  next?: Manga;
  onClose(): void;
  onNext(): void;
}

export function Reader({ manga, next, onClose, onNext }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const book = useRef<Book>(null);
  const reducedMotion = useReducedMotion() ?? false;
  const [phase, setPhase] = useState<Phase>("entering");
  const [rect, setRect] = useState<ReturnType<Book["closedRect"]>>();
  const [pages, setPages] = useState([Math.max(1, manga.lastPage)]);
  const [zoom, setZoom] = useState(1);
  const [scrub, setScrub] = useState<number | null>(null);
  const [typing, setTyping] = useState(false);
  const section = useRef<HTMLElement>(null);
  const [error, setError] = useState("");
  const [doc, setDoc] = useState<Pages | null>(null);
  const [flat, setFlat] = useState(() => localStorage.getItem("view") === "flat");

  const save = (page: number) => {
    window.library.saveProgress(manga.id, page).catch(() => setError(t.progressNotSaved));
  };
  const showBook = () => {
    const visible = book.current!.pages();
    setPages(visible);
    // la contratapa en blanco cuenta como haber llegado al final
    save(visible.at(-1) ?? manga.pageCount);
  };
  const showFlat = (page: number) => {
    const shown = Math.min(Math.max(1, page), manga.pageCount);
    setPages([shown]);
    save(shown);
  };

  useLayoutEffect(() => {
    let live = true;
    let doc: Pages | undefined;

    const cover = new Image();
    cover.crossOrigin = "anonymous";
    cover.src = coverUrl(manga.id);
    void (async () => {
      try {
        await cover.decode();
        if (!live) return;
        try {
          book.current = new Book({
            canvas: canvas.current!,
            info: manga,
            cover,
            startPage: manga.lastPage,
            reducedMotion,
            onTurn: showBook,
            onZoom: setZoom,
          });
        } catch (cause) {
          console.error(cause);
          setError(t.noGraphics);
          return;
        }
        setRect(book.current.closedRect());
        if (flat) showFlat(manga.lastPage);
        else showBook();
        doc = await openPages(manga);
        if (live) setDoc(doc);
        else doc.close();
      } catch (cause) {
        if (live) setError(t.fileError(manga.title, explain(cause)));
      }
    })();

    return () => {
      live = false;
      book.current?.dispose();
      book.current = null;
      doc?.close();
    };
    // el lector se monta una vez por manga (key en App)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // en vista plana el libro queda sin dibujar páginas
  useEffect(() => {
    if (doc && !flat) book.current?.setDocument(doc);
  }, [doc, flat]);

  const landed = useCallback(() => {
    if (phase !== "entering" || !book.current) return;
    setPhase("reading");
    void book.current.open();
  }, [phase]);

  const leave = useCallback(async (then: () => void) => {
    if (phase === "leaving" || phase === "closed") return;
    setPhase("leaving");
    if (book.current) {
      if (!flat) await book.current.close();
      setRect(book.current.closedRect());
      setPhase("closed");
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    then();
  }, [flat, phase]);

  const current = pages[0] ?? manga.pageCount;
  const forward = () => (flat ? showFlat(current + 1) : book.current?.next());
  const back = () => (flat ? showFlat(current - 1) : book.current?.previous());
  const goToPage = (page: number) => (flat ? showFlat(page) : book.current?.goToPage(page));
  /** 0 vuelve al tamaño original */
  const zoomBy = (factor: number) => {
    if (flat) setZoom((zoom) => Math.min(Math.max(1, zoom * factor), MAX_ZOOM));
    else book.current?.zoomBy(factor);
  };
  const changeView = (toFlat: boolean) => {
    if (toFlat === flat || !book.current) return;
    localStorage.setItem("view", toFlat ? "flat" : "book");
    book.current.setZoom(1);
    setZoom(1);
    setFlat(toFlat);
    if (toFlat) return setPages([current]);
    book.current.goToPage(current);
    showBook();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") return void leave(onClose);
      if (phase !== "reading" || event.target instanceof HTMLInputElement) return;
      if (event.key === " " && event.target instanceof HTMLButtonElement) return;
      const actions: Record<string, (() => void) | undefined> = {
        ArrowLeft: forward,
        " ": forward,
        PageDown: forward,
        ArrowRight: back,
        PageUp: back,
        Home: () => goToPage(1),
        End: () => goToPage(manga.pageCount),
        "+": () => zoomBy(1.4),
        "-": () => zoomBy(1 / 1.4),
        "0": () => zoomBy(0),
      };
      const action = actions[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const page = scrub ?? current;
  const commit = () => {
    if (scrub !== null) goToPage(scrub);
    setScrub(null);
  };
  const stopTyping = () => {
    setTyping(false);
    section.current?.focus(); // en el botón, la barra espaciadora no pasaría de página
  };
  const jump = (text: string) => {
    if (/^\d+$/.test(text)) goToPage(Math.min(Math.max(1, Number(text)), manga.pageCount));
    stopTyping();
  };
  // sin páginas a la vista = contratapa
  const atEnd = phase === "reading" && (pages.at(-1) ?? manga.pageCount) >= manga.pageCount;
  const label = scrub !== null || pages.length < 2 ? t.page(page) : t.pages(pages[0], pages[1]);

  return (
    <section ref={section} tabIndex={-1} className="reader" data-phase={phase} aria-label={t.reading(manga.title)}>
      <motion.div className="reader__desk" initial={{ opacity: 0 }} animate={{ opacity: phase === "leaving" || phase === "closed" ? 0 : 1 }} transition={{ duration: 0.3 }} />
      <header className="reader__bar">
        <button className="button button--quiet" onClick={() => leave(onClose)} autoFocus>{t.back}</button>
        <h1>{manga.title}</h1>
        <div className="reader__view" role="group" aria-label={t.view}>
          <button aria-pressed={!flat} onClick={() => changeView(false)} disabled={phase !== "reading"}>{t.book}</button>
          <button aria-pressed={flat} onClick={() => changeView(true)} disabled={phase !== "reading"}>{t.flat}</button>
        </div>
        <div className="reader__zoom">
          <button className="button button--quiet" onClick={() => zoomBy(1 / 1.4)} disabled={zoom <= 1} aria-label={t.zoomOut}>−</button>
          <output aria-label={t.zoom}>{t.percent(Math.round(zoom * 100))}</output>
          <button className="button button--quiet" onClick={() => zoomBy(1.4)} disabled={zoom >= MAX_ZOOM} aria-label={t.zoomIn}>+</button>
        </div>
      </header>

      <div className="reader__stage" data-zoomed={zoom > 1 || undefined} data-flat={flat || undefined}>
        <canvas ref={canvas} role="img" aria-label={label} aria-hidden={flat} />
        {flat && doc && <FlatPage doc={doc} page={current} zoom={zoom} label={label} onZoomBy={zoomBy} onNext={forward} onPrevious={back} />}
        {rect && (phase === "entering" || phase === "closed") && (
          <motion.img
            className="reader__cover"
            layoutId={`cover-${manga.id}`}
            src={coverUrl(manga.id)}
            alt=""
            style={rect}
            transition={phase === "closed" ? { duration: 0 } : { duration: 0.42, ease: [0.32, 0.72, 0, 1] }}
            onLayoutAnimationComplete={landed}
          />
        )}
        {error && <p className="reader__error" role="alert">{error}</p>}
      </div>

      <footer className="reader__foot">
        <button className="button button--quiet" onClick={forward}>{t.next}</button>
        <div className="tube">
          <span style={{ transform: `translateX(${(1 - (page - 1) / Math.max(1, manga.pageCount - 1)) * 100}%)` }} />
          <input
            type="range"
            dir="rtl"
            min={1}
            max={manga.pageCount}
            value={page}
            aria-label={t.goToPage}
            aria-valuetext={t.pageOf(page, manga.pageCount)}
            onChange={(event) => setScrub(Number(event.target.value))}
            onPointerUp={commit}
            onKeyUp={commit}
            onBlur={commit}
          />
        </div>
        <button className="button button--quiet" onClick={back}>{t.previous}</button>
        {typing ? (
          <form className="jump" onSubmit={(event) => {
            event.preventDefault();
            jump(String(new FormData(event.currentTarget).get("page")).trim());
          }}>
            <input
              name="page"
              className="field"
              inputMode="numeric"
              defaultValue={current}
              aria-label={t.goToPage}
              autoComplete="off"
              autoFocus
              onFocus={(event) => event.target.select()}
              onBlur={() => setTyping(false)}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.stopPropagation(); // si no, Escape cierra el tomo
                stopTyping();
              }}
            />
            {t.of("", manga.pageCount)}
          </form>
        ) : (
          <p aria-live="polite">
            <button className="button button--quiet" title={t.goToPage} disabled={phase !== "reading"} onClick={() => setTyping(true)}>{t.of(label, manga.pageCount)}</button>
          </p>
        )}
        {next && atEnd && (
          <button className="button" onClick={() => leave(onNext)} title={next.title} aria-label={t.readNext(next.title)}>{t.nextTome}</button>
        )}
      </footer>
    </section>
  );
}
