/**
 * Rubriques favorites (D-1103) : la personne coche celles qu'elle veut en haut du menu, hors d'un projet ouvert. Aussi celles d'un projet
 * précis (D-1417), choisi dans la liste ; les favoris d'autres projets restent sous les yeux, au même endroit.
 */
import { useState } from 'react';
import { searchFold } from '../../../core/domain/search-text';
import { FAVORITE_ENTRIES_MAX } from '../../../core/ui/layout';
import { SPACES, spaceMenu, spaceOfEntry } from '../../../core/ui/spaces';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { neverChanges } from '../../api/refresh';
import { navOf, readRecentNavs } from '../../features/projects/recent-projects';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { projectEntries, readProjectFavorite, saveFavorites } from './project-favorites';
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

/** « Budget (Refonte du site) » : un favori de projet dit toujours lequel. */
const nameOf = (e: MenuEntry): string => (e.project ? `${e.label} (${e.project})` : e.label);

export function FavoritesDialog({
  entries,
  pinned,
  projectId,
  prefs,
  onClose,
}: {
  entries: readonly MenuEntry[];
  /** Favoris de projets déjà choisis, avec leurs noms. */
  pinned: readonly MenuEntry[];
  /** Projet ouvert, proposé d'abord ; sinon le dernier ouvert. */
  projectId: string | null;
  prefs: Preferences;
  onClose: () => void;
}) {
  const [keys, setKeys] = useState<string[]>([...prefs.favorites]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const projects = useQuery(() => call('projects.list', {}), [], (n) => n.some((x) => x.entityKind === 'project')).data;
  const [wanted, setWanted] = useState(projectId);
  const open = projects?.filter((p) => p.status !== 'archived');
  // Un projet archivé, ouvert derrière la fenêtre, n'a pas de favori : le dernier projet ouvert est proposé.
  const asked = open && !open.some((p) => p.id === wanted) ? null : wanted;
  const nav = useQuery(async () => (asked ? navOf(asked) : ((await readRecentNavs())[0] ?? null)), [asked], neverChanges).data;
  const ofProject = nav ? projectEntries(nav) : [];
  // Cochées ici puis quittées pour un autre projet : elles gardent leur nom.
  const [picked, setPicked] = useState<readonly MenuEntry[]>([]);
  const named = [...pinned, ...picked.filter((e) => !pinned.some((p) => p.key === e.key))];
  const known = [...entries, ...ofProject, ...named];
  // Un favori d'un projet effacé ne se voit plus : il ne compte pas, et s'en va au prochain enregistrement.
  const kept = projects ? keys.filter((k) => projects.some((p) => p.id === readProjectFavorite(k)?.projectId) || !readProjectFavorite(k)) : keys;
  const full = kept.length >= FAVORITE_ENTRIES_MAX;
  const save = async () => {
    setBusy(true);
    try {
      await saveFavorites(prefs, kept);
      onClose();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  const chosen = favoriteEntries(kept, known);
  // Ils comptent dans les douze : la personne doit les voir pour les retirer.
  const hidden = projects ? kept.filter((k) => !known.some((e) => e.key === k)) : [];
  const typed = searchFold(text.trim());
  const answering = (list: readonly MenuEntry[]) => list.filter((e) => searchFold(nameOf(e)).includes(typed));
  const groups = favoriteGroups(entries)
    .map((g) => ({ ...g, entries: answering(g.entries) }))
    .filter((g) => g.entries.length > 0);
  // Ceux d'autres projets gardent leur case, même décochée, tant que la fenêtre est ouverte.
  const elsewhere = answering(named.filter((e) => !ofProject.some((x) => x.key === e.key)));
  const here = answering(ofProject);
  const boxes = (list: readonly MenuEntry[], label: (e: MenuEntry) => string) => (
    <div className="favorites-list">
      {list.map((e) => (
        <label key={e.key}>
          <input type="checkbox" checked={keys.includes(e.key)} disabled={full && !keys.includes(e.key)} onChange={() => { setKeys(toggleFavorite(kept, e.key)); if (e.project) setPicked([...picked.filter((x) => x.key !== e.key), e]); }} /> {label(e)}
        </label>
      ))}
    </div>
  );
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
      <p>Les rubriques cochées restent en haut du menu, dans l’ordre où vous les cochez. Quand un projet est ouvert, son menu prend la place.</p>
      <p className="small muted" role="status">
        {chosen.length > 0 ? `Dans l’ordre : ${chosen.map(nameOf).join(', ')}.` : 'Aucun favori pour l’instant.'}
        {full ? ` Vous avez atteint le maximum de ${FAVORITE_ENTRIES_MAX}.` : ''}
      </p>
      <FormField label="Rechercher une rubrique" htmlFor="favorites-search">
        <input id="favorites-search" type="search" value={text} onChange={(e) => setText(e.target.value)} />
      </FormField>
      {groups.length + here.length + elsewhere.length === 0 && <p className="muted">Aucune rubrique ne porte ce nom.</p>}
      {groups.map((g) => (
        <fieldset key={g.key} className="favorites-group">
          <legend>{g.label}</legend>
          {boxes(g.entries, (e) => e.label)}
        </fieldset>
      ))}
      {elsewhere.length > 0 && (
        <fieldset className="favorites-group">
          <legend>Projets : déjà choisies</legend>
          {boxes(elsewhere, nameOf)}
        </fieldset>
      )}
      {hidden.length > 0 && (
        <fieldset className="favorites-group" data-favorites-hidden="">
          <legend>Ne se montrent pas : projet archivé ou rubrique retirée</legend>
          {boxes(hidden.map((key) => ({ key, label: projects?.find((p) => p.id === readProjectFavorite(key)?.projectId)?.name ?? 'Rubrique absente de cette installation' })), (e) => e.label)}
        </fieldset>
      )}
      {open && open.length > 0 && (
        <fieldset className="favorites-group" data-favorites-project="">
          <legend>Dans un projet</legend>
          <FormField label="Projet" htmlFor="favorites-project">
            <select id="favorites-project" className="favorites-project" value={asked ?? nav?.projectId ?? ''} onChange={(e) => setWanted(e.target.value)}>
              {!(asked ?? nav) && <option value="">Choisir un projet</option>}
              {open.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
          {boxes(here, (e) => e.label)}
        </fieldset>
      )}
      <ErrorBanner error={error} />
      {prefs.cannotSaveReason && <p role="alert">{prefs.cannotSaveReason}</p>}
    </Modal>
  );
}
