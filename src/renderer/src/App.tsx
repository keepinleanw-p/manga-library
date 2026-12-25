import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Manga, MangaPatch } from "../../shared/types.ts";
import { AddDialog } from "./AddDialog.tsx";
import { EditDialog } from "./EditDialog.tsx";
import { explain, importManga } from "./importManga.ts";
import { setLang, t } from "./lang.ts";
import { inView, Menu, seriesOf, type View } from "./Menu.tsx";
import { Reader } from "./Reader.tsx";
import { Shelf, type Pending } from "./Shelf.tsx";
import { nextTome } from "./tomes.ts";

const fileName = (path: string) => path.split(/[\\/]/).at(-1)!;

export function App() {
  const [mangas, setMangas] = useState<Manga[] | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [, redraw] = useState({});
  const [errors, setErrors] = useState<string[]>([]);
  const [reading, setReading] = useState<Manga | null>(null);
  const [dropping, setDropping] = useState(false);
  const [chosenView, setView] = useState<View>("all");
  const [editing, setEditing] = useState<{ targets: Manga[]; whole: boolean } | null>(null);
  const [adding, setAdding] = useState<{ paths: string[]; series: string } | null>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const queue = useRef(Promise.resolve());

  // una serie sin tomos ya no existe
  const view = typeof chosenView === "object" && !mangas?.some((manga) => inView(chosenView, manga)) ? "all" : chosenView;
  const viewSeries = typeof view === "object" ? view.series : "";

  const refresh = useCallback(async () => setMangas(await window.library.list()), []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const ask = useCallback(
    async (paths: string[]) => {
      if (!paths.length) return;
      const series = await window.library.guess(paths[0], viewSeries);
      setAdding((current) => (current ? { ...current, paths: [...current.paths, ...paths] } : { paths, series }));
    },
    [viewSeries],
  );

  const add = useCallback(
    (paths: string[], series: string) => {
      const last = paths.at(-1)!;
      localStorage.setItem("folder", last.slice(0, -fileName(last).length));
      setErrors([]);
      if (view === "favorites") setView("all"); // si no, lo agregado no se vería
      const items = paths.map((path) => ({ key: crypto.randomUUID(), name: fileName(path), done: 0, path }));
      setPending((current) => [...current, ...items]);
      for (const { key, name, path } of items) {
        // de a uno: varios escaneos pesados a la vez agotarían la memoria
        queue.current = queue.current.then(async () => {
          try {
            const manga = await importManga(path, series, (done) =>
              setPending((current) => current.map((item) => (item.key === key ? { ...item, done } : item))),
            );
            await refresh();
            setView((current) => (typeof current === "object" && current.series === viewSeries && !inView(current, manga) ? "all" : current));
          } catch (error) {
            const text = t.fileError(name, explain(error));
            setErrors((current) => [...current, text]);
          }
          setPending((current) => current.filter((item) => item.key !== key));
        });
      }
    },
    [refresh, view, viewSeries],
  );

  const update = async (ids: string[], patch: MangaPatch) => {
    try {
      for (const id of ids) await window.library.update(id, patch);
    } catch (error) {
      console.error(error);
      setErrors((current) => [...current, t.changeNotSaved]);
    }
    await refresh();
  };

  useEffect(() => {
    const events = new AbortController();
    const { signal } = events;
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    window.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (hasFiles(event) && !reading) setDropping(true);
    }, { signal });
    window.addEventListener("dragleave", (event) => {
      if (!event.relatedTarget) setDropping(false);
    }, { signal });
    window.addEventListener("drop", (event) => {
      event.preventDefault();
      setDropping(false);
      if (reading) return;
      void ask([...(event.dataTransfer?.files ?? [])].map((file) => window.library.pathOf(file)).filter(Boolean));
    }, { signal });
    return () => events.abort();
  }, [ask, reading]);

  const closeReader = useCallback(async () => {
    const id = reading?.id;
    await refresh();
    setReading(null);
    requestAnimationFrame(() => document.getElementById(`manga-${id}`)?.focus({ preventScroll: true }));
  }, [reading, refresh]);

  const next = mangas && reading && nextTome(mangas, reading);
  const openNext = useCallback(async () => {
    if (!next) return;
    await refresh();
    // la portada sale del estante: el tomo tiene que estar a la vista antes de abrirse
    setView((current) => (inView(current, next) ? current : { series: next.series }));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    // uno ya terminado se relee desde la tapa
    setReading(next.lastPage >= next.pageCount ? { ...next, lastPage: 0 } : next);
  }, [next, refresh]);

  if (!mangas) return null;

  return (
    <>
      <Shelf
        mangas={mangas}
        view={view}
        pending={pending}
        errors={errors}
        readingId={reading?.id}
        onDismissErrors={() => setErrors([])}
        onPick={async () => ask(await window.library.pick(localStorage.getItem("folder")))}
        onMenu={() => menu.current?.showModal()}
        onView={setView}
        onOpen={setReading}
        onUpdate={(id, patch) => update([id], patch)}
        onEdit={(targets, whole) => setEditing({ targets, whole })}
        onRemove={async (id) => {
          if (await window.library.remove(id)) await refresh();
        }}
      />
      <Menu ref={menu} mangas={mangas} view={view} onView={setView} onLang={(lang) => {
        setLang(lang);
        redraw({});
      }} />
      {adding && (
        <AddDialog
          files={adding.paths.map(fileName)}
          guess={adding.series}
          known={seriesOf(mangas)}
          onAdd={(series) => add(adding.paths, series)}
          onClose={() => setAdding(null)}
        />
      )}
      {editing && (
        <EditDialog
          {...editing}
          known={seriesOf(mangas)}
          onSave={async (patch) => {
            await update(editing.targets.map(({ id }) => id), patch);
            if (editing.whole) setView({ series: patch.series! });
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {reading && <Reader key={reading.id} manga={reading} next={next ?? undefined} onClose={closeReader} onNext={openNext} />}
      <AnimatePresence>
        {dropping && (
          <motion.div className="drop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
            <p>{t.drop}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
