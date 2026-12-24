import { type FormEvent, useEffect, useRef } from "react";
import type { Manga, MangaPatch } from "../../shared/types.ts";
import { t } from "./lang.ts";

interface Props {
  targets: Manga[];
  /** true: se edita la serie entera; false: un tomo, con su título */
  whole: boolean;
  known: string[];
  onSave(patch: MangaPatch): void;
  onClose(): void;
}

export function EditDialog({ targets, whole, known, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const save = (event: FormEvent<HTMLFormElement>) => {
    const form = new FormData(event.currentTarget);
    const series = String(form.get("series")).trim();
    onSave(whole ? { series } : { series, title: String(form.get("title")) });
  };
  return (
    <dialog ref={dialog} className="edit" aria-labelledby="edit-title" onClose={onClose}>
      <form method="dialog" onSubmit={save}>
        <h2 id="edit-title">{whole ? t.seriesName : t.editHeading}</h2>
        {!whole && (
          <label>
            {t.titleField}
            <input name="title" defaultValue={targets[0].title} required pattern=".*\S.*" autoComplete="off" autoFocus onFocus={(event) => event.target.select()} />
          </label>
        )}
        <label>
          {t.seriesField}
          <input name="series" list="known-series" defaultValue={targets[0].series} placeholder="Vagabond" autoComplete="off" autoFocus={whole} onFocus={(event) => event.target.select()} />
        </label>
        <datalist id="known-series">{known.filter(Boolean).map((series) => <option key={series} value={series} />)}</datalist>
        <div className="edit__actions">
          <button type="button" className="button button--quiet" onClick={() => dialog.current?.close()}>{t.cancel}</button>
          <button className="button">{t.save}</button>
        </div>
      </form>
    </dialog>
  );
}
