/** Rubriques favorites (D-1103) : la personne coche celles qu'elle veut en haut du menu, dans toutes les parties de l'application. */
import { useState } from 'react';
import { searchFold } from '../../../core/domain/search-text';
import { FAVORITE_ENTRIES_MAX, FAVORITES_SCOPE } from '../../../core/ui/layout';
import { SPACES, spaceMenu, spaceOfEntry } from '../../../core/ui/spaces';
import { toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { MenuEntry } from './SpaceMenu';
import type { Preferences } from './usePreferences';
import './favorites.css';

/** Favoris à montrer, dans l'ordre choisi ; une rubrique absente de cette installation est passée sous silence. */
export const favoriteEntries = (keys: readonly string[], entries: readonly MenuEntry[]): MenuEntry[] => keys.flatMap((k) => entries.find((e) => e.key === k) ?? []);

/** Une rubrique cochée se range à la fin ; décochée, elle s'en va. */
export const toggleFavorite = (keys: readonly string[], key: string): string[] => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]);

/** Rubriques rangées comme le menu, partie par partie (D-1288) ; une page ouverte depuis une autre rubrique suit celles de sa partie. */
export function favoriteGroups(entries: readonly MenuEntry[]): { key: string; label: string; entries: MenuEntry[] }[] {
  return SPACES.flatMap((s) => {
    const groups = spaceMenu(s.key, entries).map((g) => ({ key: `${s.key}-${g.key}`, label: g.label ? `${s.label} : ${g.label.toLocaleLowerCase('fr')}` : s.label, entries: g.entries }));
    const placed = new Set(groups.flatMap((g) => g.entries.map((e) => e.key)));
    groups.at(-1)?.entries.push(...entries.filter((e) => !placed.has(e.key) && spaceOfEntry(e.key) === s.key));
    return groups;
  });
}

export function FavoritesDialog({ entries, prefs, onClose }: { entries: readonly MenuEntry[]; prefs: Preferences; onClose: () => void }) {
  const [keys, setKeys] = useState<string[]>([...prefs.favorites]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const full = keys.length >= FAVORITE_ENTRIES_MAX;
  const save = async () => {
    setBusy(true);
    try {
      if (keys.length > 0) await prefs.save(FAVORITES_SCOPE, { format: 'project-os/ui-favorites', version: 1, entries: keys });
      else await prefs.reset(FAVORITES_SCOPE);
      onClose();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  const chosen = favoriteEntries(keys, entries);
  const wanted = searchFold(text.trim());
  const groups = favoriteGroups(entries)
    .map((g) => ({ ...g, entries: g.entries.filter((e) => searchFold(e.label).includes(wanted)) }))
    .filter((g) => g.entries.length > 0);
  return (
    <Modal
      title="Mes favoris"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" data-shortcut="save" disabled={busy || !prefs.canSave} onClick={() => void save()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <p>Les rubriques cochées restent en haut du menu, quelle que soit la partie de l’application ouverte. Elles s’y rangent dans l’ordre où vous les cochez.</p>
      <p className="small muted" role="status">
        {chosen.length > 0 ? `Dans l’ordre : ${chosen.map((e) => e.label).join(', ')}.` : 'Aucun favori pour l’instant.'}
        {full ? ` Vous avez atteint le maximum de ${FAVORITE_ENTRIES_MAX}.` : ''}
      </p>
      <FormField label="Rechercher une rubrique" htmlFor="favorites-search">
        <input id="favorites-search" type="search" value={text} onChange={(e) => setText(e.target.value)} />
      </FormField>
      {groups.length === 0 && <p className="muted">Aucune rubrique ne porte ce nom.</p>}
      {groups.map((g) => (
        <fieldset key={g.key} className="favorites-group">
          <legend>{g.label}</legend>
          <div className="favorites-list">
            {g.entries.map((e) => (
              <label key={e.key}>
                <input type="checkbox" checked={keys.includes(e.key)} disabled={full && !keys.includes(e.key)} onChange={() => setKeys(toggleFavorite(keys, e.key))} /> {e.label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <ErrorBanner error={error} />
      {prefs.cannotSaveReason && <p role="alert">{prefs.cannotSaveReason}</p>}
    </Modal>
  );
}
