import { type FormEvent, useEffect, useRef, useState } from "react";
import { t } from "./lang.ts";
import { seriesName } from "./Menu.tsx";

interface Props {
  files: string[];
  /** serie que sugiere el primer archivo, "" si ninguna */
  guess: string;
  known: string[];
  onAdd(series: string): void;
  onClose(): void;
}

const NEW = "new";
const option = (series: string) => `serie:${series}`;

/** A qué manga van los archivos: uno que ya está o uno nuevo. */
export function AddDialog({ files, guess, known, onAdd, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState(guess && known.includes(guess) ? option(guess) : NEW);
  useEffect(() => {
    dialog.current?.showModal(); // enfoca el selector: con un manga nuevo, lo que falta es el nombre
    dialog.current?.querySelector("input")?.focus();
  }, []);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    onAdd(choice === NEW ? name : choice.slice(option("").length));
  };
  return (
    <dialog ref={dialog} className="edit" aria-labelledby="add-title" onClose={onClose}>
      <form method="dialog" onSubmit={submit}>
        <h2 id="add-title">{t.addTomes(files.length)}</h2>
        <ul className="edit__files">{files.map((file, index) => <li key={index}>{file}</li>)}</ul>
        <label>
          {t.mangaField}
          <select className="field" value={choice} onChange={(event) => setChoice(event.target.value)} autoFocus={choice !== NEW}>
            {known.filter(Boolean).map((series) => <option key={series} value={option(series)}>{series}</option>)}
            <option value={option("")}>{seriesName("")}</option>
            <option value={NEW}>{t.newManga}</option>
          </select>
        </label>
        {choice === NEW && (
          <label>
            {t.newMangaName}
            <input name="name" defaultValue={guess} placeholder="Vagabond" required pattern=".*\S.*" autoComplete="off" autoFocus onFocus={(event) => event.target.select()} />
          </label>
        )}
        <div className="edit__actions">
          <button type="button" className="button button--quiet" onClick={() => dialog.current?.close()}>{t.cancel}</button>
          <button className="button">{t.add}</button>
        </div>
      </form>
    </dialog>
  );
}
