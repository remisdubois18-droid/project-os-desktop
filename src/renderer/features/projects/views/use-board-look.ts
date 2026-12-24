/**
 * Présentation du tableau (D-551, D-552) : réglages de colonne, couvertures et affichages gardés, lus du projet ; affichage en cours, gardé sur
 * ce poste pour ce tableau. L'affichage choisi « à l'ouverture » s'applique une fois par ouverture de l'application.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import type { BoardLookState, BoardViewConfig } from '../../../../core/contracts/api/boards';
import { normalizeDisplay, sameDisplay, type BoardDisplay } from '../../../../core/domain/board-display';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';

export interface BoardLookUi {
  look: BoardLookState | null;
  /** Lu, ou lecture impossible : le tableau s'affiche alors sans présentation. */
  ready: boolean;
}

export function useBoardLook(projectId: string, viewKey: string, skip: boolean): BoardLookUi {
  const q = useQuery(
    async (): Promise<BoardLookState | null> => (skip ? null : await call('board.getLook', { projectId, viewKey })),
    [projectId, viewKey, skip],
    (notices) => notices.some((n) => (n.entityKind === 'board' || n.entityKind === 'card_file') && n.projectId === projectId),
  );
  // Le tableau réutilise cet écran : la présentation du tableau précédent n'est jamais montrée sur le suivant.
  const mine = q.data && q.data.projectId === projectId && q.data.viewKey === viewKey ? q.data : null;
  return { look: mine, ready: skip || mine !== null || q.failed };
}

const storageKey = (projectId: string, viewKey: string): string => `project-os.kanban-affichage.${projectId}.${viewKey}`;

function readDisplay(key: string, start: BoardDisplay): BoardDisplay {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? start : normalizeDisplay(JSON.parse(raw));
  } catch {
    return start;
  }
}

/** Tableaux déjà ouverts depuis le lancement : leur affichage d'ouverture ne s'applique plus. */
const opened = new Set<string>();

export function useBoardDisplay(a: { projectId: string; viewKey: string; /** Départ choisi par la méthode (D-597). */ start: BoardDisplay; look: BoardLookState | null; /** Le filtre peut être posé. */ filterReady: boolean; onOpenView: (config: BoardViewConfig) => void }): { display: BoardDisplay; setDisplay: (next: BoardDisplay) => void } {
  const key = storageKey(a.projectId, a.viewKey);
  const [state, setState] = useState(() => ({ key, display: readDisplay(key, a.start) }));
  const display = state.key === key ? state.display : readDisplay(key, a.start);
  const setDisplay = (next: BoardDisplay) => {
    const clean = normalizeDisplay(next);
    try {
      // Revenu au départ de la méthode : rien n'est gardé, le tableau suivra ce départ s'il change.
      if (sameDisplay(clean, a.start)) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(clean));
    } catch {
      // Poste sans stockage : l'affichage tient jusqu'à la fermeture du tableau.
    }
    setState({ key, display: clean });
  };
  const { look, filterReady } = a;
  const latest = useRef({ setDisplay, onOpenView: a.onOpenView });
  latest.current = { setDisplay, onOpenView: a.onOpenView };
  useLayoutEffect(() => {
    if (!look || !filterReady || opened.has(key)) return;
    opened.add(key);
    const first = look.views.find((v) => v.isDefault);
    if (!first) return;
    latest.current.setDisplay(first.config.display);
    latest.current.onOpenView(first.config);
  }, [key, look, filterReady]);
  return { display, setDisplay };
}
