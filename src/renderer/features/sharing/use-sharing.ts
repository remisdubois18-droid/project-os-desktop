/**
 * Données de l'écran « Partage de projets » (F2) : une requête par bloc, rechargée après chaque écriture validée (`useQuery`).
 * Aucune règle ici : tout vient du backend (`projectfile.*`, `profile.nameStatus`, `documents.getFolder`, `access.status`).
 */
import type { DocumentsFolderState } from '../../../core/contracts/api/documents';
import type { NameStatus } from '../../../core/contracts/api/core';
import type { ProjectFileList } from '../../../core/contracts/api/projectfile';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';

export interface SharingData {
  /** Espace d'équipe : les deux gestes sont remplacés par une phrase, le nom est celui du compte. */
  team: QueryState<boolean>;
  folder: QueryState<DocumentsFolderState>;
  /** Liste du dossier réservé ; jamais demandée en espace d'équipe (le backend la refuse). */
  list: QueryState<ProjectFileList | null>;
  projects: QueryState<ProjectSummary[]>;
  name: QueryState<NameStatus>;
}

export function useSharing(): SharingData {
  const team = useQuery(async () => (await call('access.status')).team, []);
  const isTeam = team.data === true;
  const folder = useQuery(() => call('documents.getFolder', {}), []);
  // Un dossier réglé ou changé (rubrique voisine) relance la liste : elle dépend du réglage lu au moment de l'appel.
  const list = useQuery(async () => (isTeam || team.data === undefined ? null : await call('projectfile.list', {})), [isTeam, team.data === undefined, folder.data?.folder ?? null]);
  const projects = useQuery(() => call('projects.list', { status: ['active', 'closed', 'archived'] }), []);
  const name = useQuery(() => call('profile.nameStatus', {}), []);
  return { team, folder, list, projects, name };
}

/**
 * Donne le focus à l'élément d'identifiant `id` (jamais perdu sur `body`). L'élément peut n'exister qu'après le rendu qui suit l'appel :
 * il est attendu une seconde au plus (temps réel) avant de renoncer.
 */
/** Génération de la dernière demande de focus : une demande plus récente annule la surveillance des précédentes. */
let focusGeneration = 0;

export function focusId(id: string | null): void {
  if (id === null) return;
  // Attente en temps réel, pas en images (instabilité constatée sous charge, `f3-relais-projet`) : l'élément est cherché pendant
  // une seconde au plus ; une fois focalisé, le focus est repris pendant 600 ms s'il retombe sur le corps du document (une
  // fenêtre qui se ferme peut le rendre tard à son déclencheur déjà retiré) ; jamais volé à un élément que la personne a choisi,
  // et seulement pour la demande la plus récente (une demande plus récente annule celle-ci).
  const generation = ++focusGeneration;
  const started = Date.now();
  const guard = (el: HTMLElement): void => {
    // Éléments focalisés après `el` (D-229) : s'il en reste un dans le document, la personne l'a choisi ou une fenêtre qui se
    // ferme va le lui rendre (le focus passe un instant par le corps) ; il n'est jamais volé. Un déclencheur déjà retiré ne compte pas.
    const later: HTMLElement[] = [];
    const onFocusIn = (e: FocusEvent): void => {
      const t = e.target as HTMLElement | null;
      if (t && t !== el && t !== document.body) later.push(t);
    };
    document.addEventListener('focusin', onFocusIn);
    const delays = [0, 50, 150, 300, 600];
    delays.forEach((delay, i) => {
      setTimeout(() => {
        if (i === delays.length - 1) document.removeEventListener('focusin', onFocusIn);
        if (generation !== focusGeneration) return;
        if (later.some((x) => x.isConnected)) return;
        const now = document.activeElement;
        if ((now === null || now === document.body) && el.isConnected) el.focus();
      }, delay);
    });
  };
  const go = (): void => {
    if (generation !== focusGeneration) return;
    const el = document.getElementById(id);
    if (el) {
      el.focus();
      guard(el);
    } else if (Date.now() - started < 1000) setTimeout(go, 16);
  };
  go();
}
