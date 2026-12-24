/**
 * Recherches prêtes et recherches enregistrées (D-600), montrées à l'ouverture de la fenêtre, avant toute saisie : un clic donne la liste.
 * « Enregistrer cette recherche » garde les mots, les critères et l'ordre du moment sous un nom.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { SAVED_SEARCH_NAME_MAX, type SavedSearch } from '../../../core/domain/saved-searches';
import { newId } from '../../../core/domain/ids';
import { Sign } from '../../components/icons';
import { Button, FormField } from '../../components/ui';
import { READY_HEAD, SAVED_HEAD, SAVED_UNREAD, SAVE_NAME_LABEL, SAVE_SEARCH } from './search-messages';
import type { SavedSearchesState } from './saved-searches';

export type SearchToRun = Omit<SavedSearch, 'id' | 'name'>;

/** Les quatre questions les plus posées, sans rien à régler. */
export const READY_SEARCHES: readonly (SearchToRun & { name: string })[] = [
  { name: 'Ce qui est bloqué', query: '', status: 'blocked', sort: 'due' },
  { name: 'Mes éléments en retard', query: '', status: 'late', person: { kind: 'me' }, sort: 'due' },
  { name: 'À faire dans les 7 jours', query: '', status: 'open', due: 'days7', sort: 'due' },
  { name: 'Ouverts sans responsable', query: '', status: 'open', person: { kind: 'none' }, sort: 'due' },
];

export function SearchShelf({ saved, onRun, onRemoved, onFailed }: { saved: SavedSearchesState; onRun(s: SearchToRun): void; onRemoved(s: SavedSearch): void; onFailed(): void }) {
  const [renaming, setRenaming] = useState<SavedSearch | null>(null);
  const shelf = useRef<HTMLDivElement>(null);
  // Le bouton utilisé disparaît : le focus va à la première recherche de la liste, jamais au début de la fenêtre.
  const remove = (gone: SavedSearch) =>
    void saved.remove(gone.id).then(() => {
      onRemoved(gone);
      shelf.current?.querySelector<HTMLElement>(`button:not([data-of="${gone.id}"])`)?.focus();
    }, onFailed);
  const endRename = (s: SavedSearch) => {
    setRenaming(null);
    requestAnimationFrame(() => shelf.current?.querySelector<HTMLElement>(`button[data-of="${s.id}"]`)?.focus());
  };
  return (
    <div className="search-shelf" ref={shelf}>
      {saved.failed && <p className="small muted">{SAVED_UNREAD}</p>}
      {saved.list.length > 0 && (
        <section aria-label={SAVED_HEAD}>
          <h3 className="search-shelf-head">{SAVED_HEAD}</h3>
          <ul className="search-shelf-list">
            {saved.list.map((search) => (
              <li key={search.id} className="search-saved" data-saved-search={search.name}>
                {renaming?.id === search.id ? (
                  <SearchNameForm initial={search.name} onCancel={() => endRename(search)} onSave={(name) => saved.put({ ...search, name })} onDone={() => endRename(search)} />
                ) : (
                  <>
                    <button type="button" className="search-saved-run" data-of={search.id} onClick={() => onRun(search)}>
                      <Sign kind="search" /> {search.name}
                    </button>
                    <Button variant="ghost" size="sm" data-of={search.id} aria-label={`Renommer « ${search.name} »`} onClick={() => setRenaming(search)}>
                      Renommer
                    </Button>
                    <Button variant="ghost" size="sm" data-of={search.id} aria-label={`Supprimer « ${search.name} »`} onClick={() => remove(search)}>
                      Supprimer
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label={READY_HEAD}>
        <h3 className="search-shelf-head">{READY_HEAD}</h3>
        <div className="search-ready">
          {READY_SEARCHES.map((s) => (
            <Button key={s.name} size="sm" onClick={() => onRun(s)}>
              {s.name}
            </Button>
          ))}
        </div>
      </section>
    </div>
  );
}

function SearchNameForm({ initial, onSave, onDone, onCancel }: { initial: string; onSave(name: string): Promise<string | null>; onDone(): void; onCancel(): void }) {
  const id = useId();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const refused = await onSave(name).catch((x: unknown) => (x instanceof Error ? x.message : 'La recherche n’a pas pu être enregistrée.'));
    setBusy(false);
    if (refused) setError(refused);
    else onDone();
  };
  return (
    <form
      className="search-name-form"
      onSubmit={(e) => void submit(e)}
      // Échap ferme ce champ seulement, pas la fenêtre.
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }}
    >
      <FormField label={SAVE_NAME_LABEL} htmlFor={id} error={error}>
        <input id={id} type="text" autoFocus maxLength={SAVED_SEARCH_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <Button type="submit" size="sm" disabled={busy}>
        Enregistrer
      </Button>
      <Button variant="ghost" size="sm" onClick={onCancel}>
        Annuler
      </Button>
    </form>
  );
}

/** Bouton « Enregistrer cette recherche », puis son nom. */
export function SaveSearch({ saved, search, onSaved }: { saved: SavedSearchesState; search: SearchToRun; onSaved(name: string): void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLSpanElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) button.current?.querySelector('button')?.focus();
    wasOpen.current = open;
  }, [open]);
  if (!saved.ready) return null;
  if (!open) {
    return (
      <span ref={button}>
        <Button variant="ghost" size="sm" className="search-save" onClick={() => setOpen(true)}>
          <Sign kind="star" /> {SAVE_SEARCH}
        </Button>
      </span>
    );
  }
  return (
    <SearchNameForm
      initial=""
      onCancel={() => setOpen(false)}
      onSave={async (name) => {
        const refused = await saved.put({ ...search, id: newId(), name });
        if (!refused) onSaved(name.trim());
        return refused;
      }}
      onDone={() => setOpen(false)}
    />
  );
}
