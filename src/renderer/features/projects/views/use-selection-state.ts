/**
 * Mode « Choisir des cartes » du tableau Kanban (T5a, UC-16, UC-37) : mode, choix, annonces, annulation, remise à zéro. Le choix suit
 * l'affichage : une carte qui n'est plus affichée (filtre, archive, suppression par un autre poste) sort du choix et une phrase le dit
 * (`pruneSelection`, règle du noyau) ; une action ne s'applique jamais à une carte que l'on ne voit pas. Tout est rangé avec le
 * tableau où il est né (leçon 6) : un tableau voisin ne reçoit rien de l'ancien. Les droits sont lus **sans trace** (`permissionFor`).
 * D-66 : choisir ne change rien du projet.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useQuery } from '../../../api/hooks';
import { permissionFor } from '../../../components/permissions';
import { NOTHING_TO_CHOOSE, SELECT_OFF, SELECT_ON, columnChosen, noLongerShown } from './kanban-select-messages';

export interface UndoAction {
  /** Phrase affichée dans le message. */
  text: string;
  /** Nom accessible du bouton « Annuler » (il cite ce qui est annulé). */
  name: string;
  /** Défait l'opération en une seule opération ; rend la phrase d'annonce. Lève une erreur dite si c'est impossible. */
  run: () => Promise<string>;
}

export interface SelectionRights {
  /** `board.moveCards` et `board.placeCard` acquis : « Déplacer vers… ». */
  move: boolean;
  /** `label.setOnCards`, `label.attach` et `label.detach` acquis : « Étiqueter… » (la lecture des étiquettes est vérifiée à part). */
  label: boolean;
  ready: boolean;
}

const NO_RIGHTS: SelectionRights = { move: false, label: false, ready: false };

/** Droits des actions groupées, lus sans trace ; rien n'est lu quand `skip` est vrai (lecture seule, repli, copie). */
export function useSelectionRights(projectId: string, skip: boolean): SelectionRights {
  const q = useQuery(
    async (): Promise<SelectionRights> => {
      if (skip) return { ...NO_RIGHTS, ready: true };
      const methods = ['board.moveCards', 'board.placeCard', 'label.setOnCards', 'label.attach', 'label.detach'] as const;
      const [moveCards, placeCard, setOnCards, attach, detach] = await Promise.all(methods.map((m) => permissionFor(m, projectId)));
      return { ready: true, move: moveCards === 'yes' && placeCard === 'yes', label: setOnCards === 'yes' && attach === 'yes' && detach === 'yes' };
    },
    [projectId, skip],
    (notices) => notices.some((n) => n.entityKind.startsWith('access')),
  );
  return q.data ?? NO_RIGHTS;
}

interface State {
  viewKey: string;
  active: boolean;
  raw: string[];
  undo: UndoAction | null;
  busy: boolean;
}

export interface SelectionState {
  allowed: boolean;
  active: boolean;
  /** Choix brut ; le choix effectif est `pruneSelection(raw, cartes affichées)`. */
  raw: string[];
  undo: UndoAction | null;
  busy: boolean;
  enter(): void;
  /** Quitte le mode ; le focus revient à « Menu du tableau ». */
  leave(): void;
  toggle(id: string): void;
  /** Ajoute les cartes affichées d'une colonne au choix. */
  chooseColumn(ids: readonly string[], column: string): void;
  clear(): void;
  /** Aligne le choix brut sur le choix effectif (cartes qui ne sont plus affichées) et le dit. */
  sync(effective: readonly string[]): void;
  setUndo(undo: UndoAction | null): void;
  setBusy(busy: boolean): void;
  /** Remet tout à zéro (changement de tableau). */
  reset(): void;
  /** Focus sur le bouton « Terminer » de la barre (après une action groupée). */
  focusDone(): void;
}

/**
 * `allowed` : le mode est proposé (écriture possible, projet actif, hors copie et repli). Quand il cesse de l'être (clôture par un
 * autre poste, droit retiré), le mode se referme.
 */
export function useSelectionState(a: { viewKey: string; allowed: boolean; root: RefObject<HTMLElement | null>; say: (text: string) => void }): SelectionState {
  const { viewKey, allowed, root, say } = a;
  const fresh: State = { viewKey, active: false, raw: [], undo: null, busy: false };
  const [state, setState] = useState<State>(fresh);
  // Tout état est rangé avec le tableau où il est né : celui d'un autre tableau n'est jamais lu, même un rendu.
  const current = state.viewKey === viewKey ? state : fresh;
  const live = allowed ? current : { ...fresh, undo: current.undo };
  const sayRef = useRef(say);
  sayRef.current = say;
  // Mise à jour fonctionnelle : plusieurs gestes dans le même rendu (poser le message « Annuler », vider le choix) s'ajoutent sans s'écraser.
  const set = (patch: Partial<State> | ((base: State) => Partial<State>)) =>
    setState((prev) => {
      const base = prev.viewKey === viewKey ? prev : fresh;
      return { ...base, viewKey, ...(typeof patch === 'function' ? patch(base) : patch) };
    });
  const focusBoardMenu = () => window.setTimeout(() => root.current?.querySelector<HTMLElement>('[data-testid="kanban-board-menu"]')?.focus(), 0);

  // Le droit disparaît (projet clos, compte changé) pendant que le mode est ouvert : il se referme, le focus va à un contrôle visible.
  useEffect(() => {
    if (!current.active || allowed) return;
    setState({ viewKey, active: false, raw: [], undo: null, busy: false });
    const el = root.current?.querySelector<HTMLElement>('[data-testid="kanban-board-menu"]') ?? root.current?.querySelector<HTMLElement>('.kanban-filter-open');
    el?.focus();
  }, [current.active, allowed]);

  return {
    allowed,
    active: live.active,
    raw: live.raw,
    undo: live.undo,
    busy: live.busy,
    enter: () => {
      if (!allowed) return;
      set({ active: true, raw: [] });
      sayRef.current(SELECT_ON);
    },
    leave: () => {
      set({ active: false, raw: [], busy: false });
      sayRef.current(SELECT_OFF);
      focusBoardMenu();
    },
    toggle: (id) => set((b) => ({ raw: b.raw.includes(id) ? b.raw.filter((x) => x !== id) : [...b.raw, id] })),
    chooseColumn: (ids, column) => {
      set((b) => {
        const next = [...b.raw];
        for (const id of ids) if (!next.includes(id)) next.push(id);
        return { raw: next };
      });
      sayRef.current(ids.length === 0 ? NOTHING_TO_CHOOSE : columnChosen(ids.length, column));
    },
    clear: () => set({ raw: [] }),
    sync: (effective) => {
      if (effective.length === current.raw.length) return;
      sayRef.current(noLongerShown(current.raw.length - effective.length));
      set({ raw: [...effective] });
    },
    setUndo: (undo) => set({ undo }),
    setBusy: (busy) => set({ busy }),
    reset: () => setState({ viewKey, active: false, raw: [], undo: null, busy: false }),
    focusDone: () => {
      // Une fenêtre qui se ferme rend d'abord le focus à son déclencheur : on attend qu'elle ait disparu, puis le focus va à « Terminer ».
      let tries = 0;
      const attempt = () => {
        const done = root.current?.querySelector<HTMLElement>('[data-testid="kanban-select-done"]');
        if (done && !document.querySelector('[role="dialog"]')) {
          // Le nettoyage de la fenêtre (retour du focus à son déclencheur) passe après le rendu : on prend le focus juste après lui.
          window.setTimeout(() => (root.current?.querySelector<HTMLElement>('[data-testid="kanban-select-done"]') ?? done).focus(), 80);
        } else if (++tries < 40) window.setTimeout(attempt, 30);
      };
      window.setTimeout(attempt, 0);
    },
  };
}
