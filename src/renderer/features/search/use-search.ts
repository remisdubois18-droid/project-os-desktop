/**
 * Logique de la fenêtre « Rechercher » (T10), sans écran : une recherche part **après une pause de saisie (300 ms) ou à Entrée** ;
 * **un compteur de requêtes écarte toute réponse plus ancienne que la dernière demande** (jamais d'écrasement par une réponse en
 * retard). **Rien n'est gardé** : ni stockage du navigateur, ni liste de
 * recherches récentes ; l'état meurt avec la fenêtre. Seule une recherche que la personne enregistre l'est (`saved-searches.ts`, D-600).
 */
import { useEffect, useRef, useState } from 'react';
import type { SearchHit, SearchResult } from '../../../core/contracts/api/search';
import type { SavedSearch, SearchChoices } from '../../../core/domain/saved-searches';
import { excludedWords, hasCriteria, type SearchCriteria } from '../../../core/domain/search-filters';
import type { SearchSort } from '../../../core/domain/search-rank';
import { parseQuery } from '../../../core/domain/search-text';
import { sameName } from '../../../core/domain/workcal-resolve';
import { dirtyGuards } from '../../components/leave-guard';
import { aliasChoice, type PersonChoice } from '../../components/people-context';
import { call } from '../../api/client';
import { requestDocument } from '../../shell/menu/document-request';
import { requestMeeting, requestPassage } from '../../shell/menu/meeting-request';
import { bookingAnchor, formAnchor, supplierAnchor, type Route } from '../../shell/navigation';
import { KIND_ORDER, ME_UNKNOWN, SEARCH_ERROR, SEARCH_TOO_SHORT_MESSAGE } from './search-messages';

export const SEARCH_PAUSE_MS = 300;

export type SearchStatus = 'idle' | 'short' | 'loading' | 'ready' | 'error';

export interface SearchState {
  query: string;
  includeArchived: boolean;
  includeTrash: boolean;
  sort: SearchSort;
  /** Critères choisis (D-600) ; vide : les mots seuls. */
  choices: SearchChoices;
  /** Types des éléments trouvés, pour proposer le critère « type ». */
  types: readonly string[];
  status: SearchStatus;
  hits: SearchHit[];
  total: number;
  more: boolean;
  capped: boolean;
  /** Requête dont viennent les résultats montrés (celle de la dernière réponse retenue). */
  answered: string;
  message: string;
}

export interface SearchDeps {
  search(params: { query: string; includeArchived: boolean; includeTrash: boolean; sort: SearchSort; offset: number; limit: number; criteria?: SearchCriteria; projectId?: string }): Promise<SearchResult>;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export const initialSearchState = (): SearchState => ({
  query: '',
  includeArchived: false,
  includeTrash: false,
  sort: 'relevance',
  choices: {},
  types: [],
  status: 'idle',
  hits: [],
  total: 0,
  more: false,
  capped: false,
  answered: '',
  message: '',
});

export const SEARCH_PAGE = 50;

/** Toutes les écritures du nom d'une personne ; `me` : la personne qui utilise l'application, `null` si elle n'est pas connue. */
export type NamesOf = (person: 'me' | { name: string }) => readonly string[] | null;

/** Écritures cherchées pour une personne de la liste, retrouvée par son nom ou par une autre écriture (ancien nom, fusion). */
export function searchedNames(people: readonly PersonChoice[], who: 'me' | { name: string }): readonly string[] | null {
  const person = who === 'me' ? people.find((p) => p.self) : (people.find((p) => sameName(p.name, who.name)) ?? aliasChoice(who.name, people) ?? { name: who.name });
  return person ? [person.name, ...(person.aliases ?? [])] : null;
}

/** Critères envoyés, d'après les choix ; `null` : « moi » n'est pas connu. */
export function criteriaOf(c: SearchChoices, namesOf: NamesOf): SearchCriteria | null {
  const who = c.person;
  const people = !who ? undefined : who.kind === 'none' ? [] : namesOf(who.kind === 'named' ? { name: who.name } : 'me');
  if (people === null) return null;
  return {
    ...(c.type ? { type: c.type } : {}),
    ...(c.status ? { status: c.status } : {}),
    ...(people ? { people: [...people] } : {}),
    ...(c.due ? { due: c.due } : {}),
    ...(c.without?.trim() ? { without: c.without } : {}),
  };
}

export const hasChoices = (c: SearchChoices): boolean => !!(c.type || c.status || c.person || c.due || excludedWords({ without: c.without }).length > 0);

export class SearchController {
  private s: SearchState = initialSearchState();
  private seq = 0;
  private timer: unknown = null;
  private disposed = false;

  constructor(
    private readonly deps: SearchDeps,
    private readonly onChange: (s: SearchState) => void,
    private readonly namesOf: NamesOf = (p) => (p === 'me' ? null : [p.name]),
  ) {}

  get state(): SearchState {
    return this.s;
  }

  private set(patch: Partial<SearchState>): void {
    if (this.disposed) return;
    this.s = { ...this.s, ...patch };
    this.onChange(this.s);
  }

  setQuery(query: string): void {
    this.set({ query });
    this.cancelTimer();
    this.timer = this.deps.setTimer(() => void this.run(0), SEARCH_PAUSE_MS);
  }

  /** Entrée : cherche tout de suite. */
  submit(): void {
    this.cancelTimer();
    void this.run(0);
  }

  setIncludeArchived(v: boolean): void {
    this.set({ includeArchived: v });
    this.rerun();
  }

  setIncludeTrash(v: boolean): void {
    this.set({ includeTrash: v });
    this.rerun();
  }

  setSort(sort: SearchSort): void {
    this.set({ sort });
    this.rerun();
  }

  /** Change des critères (D-600) ; `undefined` retire le critère. */
  setChoices(patch: SearchChoices): void {
    this.set({ choices: { ...this.s.choices, ...patch } });
    // Un texte se tape lettre à lettre : même pause que le champ principal.
    if (patch.without === undefined) return this.rerun();
    this.cancelTimer();
    this.timer = this.deps.setTimer(() => void this.run(0), SEARCH_PAUSE_MS);
  }

  /** Reprend une recherche enregistrée ou prête, en entier. */
  apply(s: Omit<SavedSearch, 'id' | 'name'>): void {
    const { query, sort, includeArchived = false, includeTrash = false, type, status, person, due, without, projectId } = s;
    this.set({ query, sort, includeArchived, includeTrash, choices: { type, status, person, due, without, projectId } });
    this.submit();
  }

  /** Les personnes viennent d'être lues : une recherche par responsable déjà lancée est refaite avec toutes leurs écritures. */
  peopleRead(): void {
    if (this.s.choices.person && this.s.status !== 'idle') this.rerun();
  }

  loadMore(): void {
    const shown = this.s.status === 'ready' || (this.s.status === 'error' && this.s.hits.length > 0);
    if (shown && this.s.more) void this.run(this.s.hits.length);
  }

  dispose(): void {
    this.disposed = true;
    this.seq += 1; // toute réponse encore en route est écartée
    this.cancelTimer();
  }

  private rerun(): void {
    this.cancelTimer();
    void this.run(0);
  }

  private cancelTimer(): void {
    if (this.timer !== null) this.deps.clearTimer(this.timer);
    this.timer = null;
  }

  private async run(offset: number): Promise<void> {
    this.cancelTimer();
    const mine = ++this.seq;
    const asked = this.s.query;
    const parsed = parseQuery(asked);
    const { choices } = this.s;
    if (parsed.problem === 'empty' && !hasChoices(choices)) {
      this.set({ status: 'idle', hits: [], types: [], total: 0, more: false, capped: false, answered: '', message: '' });
      return;
    }
    if (parsed.problem === 'short') {
      this.set({ status: 'short', hits: [], total: 0, more: false, capped: false, answered: '', message: SEARCH_TOO_SHORT_MESSAGE });
      return;
    }
    const criteria = criteriaOf(choices, this.namesOf);
    if (criteria === null) {
      this.set({ status: 'error', hits: [], total: 0, more: false, capped: false, answered: '', message: ME_UNKNOWN });
      return;
    }
    if (offset === 0) this.set({ status: 'loading', message: '' });
    const { includeArchived, includeTrash, sort } = this.s;
    try {
      const result = await this.deps.search({ query: asked, includeArchived, includeTrash, sort, offset, limit: SEARCH_PAGE, ...(hasCriteria(criteria) ? { criteria } : {}), ...(choices.projectId ? { projectId: choices.projectId } : {}) });
      if (mine !== this.seq) return; // une demande plus récente a été faite : cette réponse est écartée
      this.set({
        status: 'ready',
        hits: offset === 0 ? result.hits : [...this.s.hits, ...result.hits],
        types: result.types ?? [],
        total: result.total,
        more: result.more,
        capped: result.capped,
        answered: asked,
        message: '',
      });
    } catch {
      if (mine !== this.seq) return;
      // Jamais la requête ni un détail technique dans le message.
      // « Voir la suite » en erreur (g46, D-1 d'AUD-3) : les résultats déjà montrés restent, la suite se relance.
      if (offset > 0) {
        this.set({ status: 'error', message: SEARCH_ERROR });
        return;
      }
      this.set({ status: 'error', hits: [], total: 0, more: false, capped: false, answered: '', message: SEARCH_ERROR });
    }
  }
}

/** Dépendances réelles. */
export function realDeps(): SearchDeps {
  return {
    search: (p) => call('search.run', p),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  };
}

/** Contrôleur lié à l'écran ; démonté avec lui (état oublié, réponse en route écartée). */
export function useSearch(deps: SearchDeps = realDeps(), namesOf?: NamesOf): { state: SearchState; controller: SearchController } {
  const [state, setState] = useState<SearchState>(initialSearchState);
  const ref = useRef<SearchController | null>(null);
  const names = useRef(namesOf);
  names.current = namesOf;
  ref.current ??= new SearchController(deps, setState, (p) => (names.current ? names.current(p) : null));
  useEffect(() => {
    const c = ref.current!;
    return () => c.dispose();
  }, []);
  return { state, controller: ref.current };
}

/* ------------------------------------------------------------------------------------------------- Clavier */

export interface ShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
  target: unknown;
}

/** Champ de texte riche ou commentaire en cours de saisie : Ctrl + K n'y est pas pris. */
function inRichText(target: unknown): boolean {
  const el = target as { closest?: (s: string) => unknown } | null;
  return !!el?.closest?.('textarea, [contenteditable=""], [contenteditable="true"], [role="textbox"], .ProseMirror');
}

/**
 * Ctrl + K (Cmd + K sur Mac) ouvre la fenêtre. Désactivé : pendant la composition d'un texte, dans un champ de texte riche ou un
 * commentaire, quand une autre fenêtre de dialogue est ouverte (pas d'empilement), ou quand la fenêtre est déjà ouverte. Le bouton
 * « Rechercher » reste le chemin sûr.
 */
export function shortcutOpensSearch(e: ShortcutEvent, state: { searchOpen: boolean; otherDialogOpen: boolean }): boolean {
  if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return false;
  if (e.isComposing) return false;
  if (state.searchOpen || state.otherDialogOpen) return false;
  return !inRichText(e.target);
}

/** Vrai s'il existe, dans l'écran, un texte écrit et pas encore enregistré (formulaire « sali » ou commentaire en cours). */
export function hasUnsavedDraft(): boolean {
  if (dirtyGuards().length > 0) return true;
  if (typeof document === 'undefined') return false;
  return [...document.querySelectorAll<HTMLTextAreaElement>('textarea[id^="comment-new-"]')].some((t) => t.value.trim() !== '');
}

/** Une fenêtre de dialogue est-elle ouverte ? */
export function otherDialogOpen(): boolean {
  return typeof document !== 'undefined' && document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

/* ------------------------------------------------------------------------------------------------- Ouvrir un résultat */

/** Écran à ouvrir pour un résultat (routes réelles de l'espace : fiche d'une carte, onglet « Réunions », projet). */
/** Version d'un document à ouvrir à l'arrivée sur l'onglet « Documents » (X-S ; consommée par `takeRequestedDocument`). */
export interface DocumentOpening {
  documentId: string;
  versionId: string;
}

/**
 * Où mène un résultat. Les familles d'avant gardent leur forme (`{ route, meetingId }`) ; une version d'un document (X-S) mène à
 * l'onglet « Documents » de son projet et porte en plus `document` (document et version), que l'écran dépose par `requestDocument`.
 */
export function routeOfHit(hit: Pick<SearchHit, 'kind' | 'id' | 'projectId' | 'itemId'> & { parent?: SearchHit['parent']; day?: SearchHit['day'] }): { route: Route; meetingId: string | null; document?: DocumentOpening } {
  // D-1380. Le calendrier des salles est à tous les projets : une réservation s'y ouvre, qu'elle ait un projet ou non.
  if (hit.kind === 'booking') return { route: { kind: 'section', key: 'bookings', anchor: bookingAnchor(hit.id, hit.day ?? '') }, meetingId: null };
  if (hit.kind === 'model') return { route: { kind: 'section', key: 'project-templates', anchor: `modele-${hit.id}` }, meetingId: null };
  if (hit.kind === 'form') return { route: hit.projectId === null ? { kind: 'section', key: 'requests', anchor: formAnchor(hit.id) } : { kind: 'project', projectId: hit.projectId, tab: 'tab:forms', anchor: hit.id }, meetingId: null };
  if (hit.kind === 'survey' && hit.projectId !== null) return { route: { kind: 'project', projectId: hit.projectId, tab: 'tab:surveys', anchor: hit.id }, meetingId: null };
  // À aucun projet (D-830) : la rubrique s'ouvre sur sa ligne.
  if (hit.projectId === null) return { route: hit.kind === 'supplier' ? { kind: 'section', key: 'suppliers', anchor: supplierAnchor(hit.id) } : { kind: 'section', key: 'bookings', anchor: hit.id }, meetingId: null };
  if (hit.kind === 'runsheet') return { route: { kind: 'project', projectId: hit.projectId, tab: 'tab:runsheets', anchor: hit.id }, meetingId: null };
  if (hit.kind === 'project') return { route: { kind: 'project', projectId: hit.projectId }, meetingId: null };
  if (hit.kind === 'document' && hit.itemId) return { route: { kind: 'project', projectId: hit.projectId, tab: 'tab:documents' }, meetingId: null, document: { documentId: hit.itemId, versionId: hit.id } };
  // Pièce jointe d'une réunion (D-322) : la réunion qui la porte ; d'une carte : la fiche de la carte (dernière ligne).
  if (hit.kind === 'file' && hit.parent === 'meeting' && hit.itemId) return { route: { kind: 'project', projectId: hit.projectId, tab: 'tab:meetings' }, meetingId: hit.itemId };
  if ((hit.kind === 'meeting' || hit.kind === 'spoken') && hit.itemId) return { route: { kind: 'project', projectId: hit.projectId, tab: 'tab:meetings' }, meetingId: hit.itemId };
  return { route: { kind: 'project', projectId: hit.projectId, ...(hit.itemId ? { itemId: hit.itemId } : {}) }, meetingId: null };
}

/**
 * Ouvrir un résultat : dépose la demande de la réunion (onglet « Réunions ») ou de la version d'un document (onglet « Documents »,
 * X-S) pour le projet visé, puis rend l'écran où aller. Seule implémentation du geste, appelée par `SearchDialog` ; l'ouverture ne
 * restaure ni ne désarchive rien.
 */
export function requestOpening(hit: Pick<SearchHit, 'kind' | 'id' | 'projectId' | 'itemId'> & { parent?: SearchHit['parent']; day?: SearchHit['day']; spoken?: SearchHit['spoken'] }): Route {
  const { route, meetingId, document } = routeOfHit(hit);
  if (hit.projectId === null) return route;
  if (meetingId) requestMeeting(hit.projectId, meetingId);
  // Ce qui s'est dit (D-1074) : la réunion s'ouvre sur le passage.
  if (meetingId && hit.spoken) requestPassage(meetingId, hit.spoken.recordingId, { ...hit.spoken, last: hit.spoken.first });
  if (document) requestDocument(hit.projectId, document.documentId, document.versionId);
  return route;
}

/**
 * Réponse qu'ouvre la touche Entrée quand la personne n'en a choisi aucune (D-1507) : la première. -1 quand rien ne répond vraiment : gestes
 * seulement « au plus proche », ou résultats d'une saisie précédente (la recherche est alors lancée tout de suite).
 */
export function answerOfEnter(state: Pick<SearchState, 'status' | 'answered' | 'query'>, gestures: readonly { close?: boolean }[], hits: number): number {
  if (gestures.length > 0) return gestures[0]!.close ? -1 : 0;
  return hits > 0 && state.status === 'ready' && state.answered.trim() === state.query.trim() ? 0 : -1;
}

/** Résultats rangés par famille (`KIND_ORDER`), l'ordre du classement gardé dans chaque famille. */
export function groupedHits(hits: readonly SearchHit[]): SearchHit[] {
  return KIND_ORDER.flatMap((k) => hits.filter((h) => h.kind === k));
}
