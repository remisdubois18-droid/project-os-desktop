/**
 * État des menus du tableau et de la colonne (TL2) : renommage en cours, ajout en tête ouvert, droits lus **sans trace**
 * (`permissionFor`, jamais un appel pour voir : un refus serait inscrit au Journal d'un compte limité), focus rendu. `KanbanView`
 * ne reçoit que du câblage ; tout ce qui est ouvert se remet à zéro quand le tableau change (le composant est réutilisé).
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { permissionFor } from '../../../components/permissions';
import { useQuery } from '../../../api/hooks';

export interface MenuRights {
  /** Renommer une colonne (`board.updateColumn`). */
  rename: boolean;
  /** Ajouter en tête : créer la carte (`items.create`), puis la mettre en tête (`items.reorder` dans la première colonne, `board.placeCard` ailleurs). */
  create: boolean;
  reorder: boolean;
  place: boolean;
}

const NONE: MenuRights = { rename: false, create: false, reorder: false, place: false };

/** Droits des menus du tableau, lus sans trace ; relus quand les comptes ou les droits changent. Rien n'est lu quand `skip` est vrai. */
export function useMenuRights(projectId: string, skip: boolean): MenuRights {
  const q = useQuery(
    async (): Promise<MenuRights> => {
      if (skip) return NONE;
      const [rename, create, reorder, place] = await Promise.all(['board.updateColumn', 'items.create', 'items.reorder', 'board.placeCard'].map((m) => permissionFor(m, projectId)));
      return { rename: rename === 'yes', create: create === 'yes', reorder: reorder === 'yes', place: place === 'yes' };
    },
    [projectId, skip],
    (notices) => notices.some((n) => n.entityKind.startsWith('access')),
  );
  return q.data ?? NONE;
}

type FocusTarget = { kind: 'title'; columnId: string } | { kind: 'menu'; columnId: string } | { kind: 'board' };

export interface BoardMenus {
  renaming: string | null;
  topFor: string | null;
  startRename(columnId: string): void;
  /** Fin du renommage : le focus va au titre de la colonne (au menu du tableau si elle a disparu). */
  endRename(columnId: string): void;
  /** Ferme le renommage et l'ajout en tête ouverts (projet clos, droit retiré, tableau en repli) ; le focus va à un contrôle visible. */
  closeAll(): void;
  openTop(columnId: string): void;
  /** Fin de l'ajout en tête : le focus va au bouton « Menu » de la colonne. */
  closeTop(columnId: string): void;
  reset(): void;
}

/**
 * `columnIds` : colonnes réellement affichées. Un renommage ou un ajout ouvert sur une colonne retirée par un autre poste se ferme,
 * et le focus passe à un contrôle visible (le menu du tableau, sinon le bouton « Filtrer »), jamais à la page.
 */
export function useBoardMenus(viewKey: string, columnIds: readonly string[], root: RefObject<HTMLElement | null>): BoardMenus {
  // Tout état est rangé avec le tableau où il est né : un état du tableau précédent n'est jamais lu, même un rendu.
  const [state, setState] = useState<{ viewKey: string; renaming: string | null; topFor: string | null }>({ viewKey, renaming: null, topFor: null });
  const current = state.viewKey === viewKey ? state : { viewKey, renaming: null, topFor: null };
  const pending = useRef<FocusTarget | null>(null);
  const set = (patch: Partial<{ renaming: string | null; topFor: string | null }>) => setState({ ...current, viewKey, ...patch });

  const fallback = (): HTMLElement | null =>
    root.current?.querySelector<HTMLElement>('[data-testid="kanban-board-menu"]') ?? root.current?.querySelector<HTMLElement>('.kanban-filter-open') ?? null;

  // Une colonne retirée par un autre poste pendant qu'on la renomme ou qu'on y ajoute : on referme, le focus ne se perd pas.
  useEffect(() => {
    const gone = (id: string | null) => id !== null && !columnIds.includes(id);
    if (!gone(current.renaming) && !gone(current.topFor)) return;
    pending.current = { kind: 'board' };
    setState({ viewKey, renaming: gone(current.renaming) ? null : current.renaming, topFor: gone(current.topFor) ? null : current.topFor });
  });

  // Après chaque rendu : le focus demandé est rendu dès que sa cible existe ; une cible disparue cède la place au repli.
  useEffect(() => {
    const target = pending.current;
    if (!target) return;
    const q = (s: string) => root.current?.querySelector<HTMLElement>(s) ?? null;
    const el =
      target.kind === 'title'
        ? q(`.kanban-col[data-column-id="${target.columnId}"] [data-testid="kanban-col-title"]`)
        : target.kind === 'menu'
          ? q(`.kanban-col[data-column-id="${target.columnId}"] [data-testid="kanban-col-menu"]`)
          : null;
    if (current.renaming !== null && target.kind === 'title') return; // le champ est encore ouvert
    pending.current = null;
    (el ?? fallback())?.focus();
  });

  return {
    renaming: current.renaming,
    topFor: current.topFor,
    startRename: (columnId) => set({ renaming: columnId }),
    endRename: (columnId) => {
      pending.current = { kind: 'title', columnId };
      set({ renaming: null });
    },
    openTop: (columnId) => set({ topFor: columnId }),
    closeTop: (columnId) => {
      pending.current = { kind: 'menu', columnId };
      set({ topFor: null });
    },
    closeAll: () => {
      pending.current = { kind: 'board' };
      setState({ viewKey, renaming: null, topFor: null });
    },
    reset: () => {
      pending.current = null;
      setState({ viewKey, renaming: null, topFor: null });
    },
  };
}
