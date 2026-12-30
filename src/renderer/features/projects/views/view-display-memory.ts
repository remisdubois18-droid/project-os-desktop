/**
 * Mémoire d'affichage des vues (T8, UC-16, UC-15) : mode et jour de repère du Calendrier, échelle et regroupement du Planning,
 * repli de la section de répartition. **Gardée dans la mémoire de l'écran seulement** (jamais écrite, jamais envoyée), selon la
 * règle de `projectNavAdapter.ts` (point 2 de la fiche, choix 1) : la clé est (compte, projet, vue) ; les réglages restent tant que
 * le projet courant ne change pas (changer de vue puis revenir les retrouve) ; ceux d'un autre projet sont oubliés (revenir au
 * projet A après B donne les réglages de départ) ; un changement de compte efface tout ; compte pas encore lu : rien n'est lu ni
 * gardé. Les trois formes de réglages sont fixées ici, en entier, pour que les lots suivants n'aient rien à modifier.
 */
import { useState } from 'react';
import type { TimelineGroupBy } from '../../../../core/domain/card-groups';
import type { TimelineScale } from '../../../../core/domain/timeline-scale';
import { useCurrentPerson } from './use-current-person';

/** `anchor` : jour de repère (date ISO) ; `null` : le jour courant, lu à l'écran, jamais par la mémoire. */
export interface CalendarDisplay {
  mode: 'month' | 'week' | 'list';
  anchor: string | null;
}
export interface TimelineDisplay {
  scale: TimelineScale;
  groupBy: TimelineGroupBy;
}
export interface SpreadDisplay {
  folded: boolean;
}
/** Échelle choisie dans le Gantt (D-440) ; « auto » : selon la durée montrée. */
export interface GanttDisplay {
  scale: TimelineScale;
  /** Largeur du tableau à gauche des barres (D-555) ; absente : celle de départ. */
  table?: number;
}

export const CALENDAR_DEFAULT: CalendarDisplay = { mode: 'month', anchor: null };
export const TIMELINE_DEFAULT: TimelineDisplay = { scale: 'auto', groupBy: 'none' };
// Repliée au départ (D-113, choix d'ORCH réversible) : la section ne lit rien (tableau, étiquettes, archive) tant qu'on ne l'ouvre pas ;
// le tableau de bord garde ainsi exactement les lectures qu'il avait avant T8.
export const SPREAD_DEFAULT: SpreadDisplay = { folded: true };
export const GANTT_DEFAULT: GanttDisplay = { scale: 'auto' };

/** Plan de l'équipe (D-558) : premier lundi montré (`null` : cette semaine), nombre de semaines, compléments demandés. */
export interface TeamDisplay {
  anchor: string | null;
  weeks: 2 | 4 | 8;
  others: boolean;
  everyone: boolean;
}
export const TEAM_DEFAULT: TeamDisplay = { anchor: null, weeks: 4, others: false, everyone: false };

/** Charge des personnes sous les barres du Gantt (D-1052), demandée depuis « Analyser » dans tout affichage du Planning. */
export interface LoadDisplay {
  shown: boolean;
}
export const LOAD_DEFAULT: LoadDisplay = { shown: false };

type Kind = 'calendar' | 'timeline' | 'spread' | 'gantt' | 'team' | 'load';

interface Memory {
  projectId: string | null;
  accountKey: string | null;
  values: Map<string, unknown>;
}

const memory: Memory = { projectId: null, accountKey: null, values: new Map() };

/** Oublie tout (essais). */
export function resetDisplayMemory(): void {
  memory.projectId = null;
  memory.accountKey = null;
  memory.values = new Map();
}

/** Aligne la mémoire sur (compte, projet) : un autre projet ou un autre compte efface ce qui était gardé. */
function align(projectId: string, accountKey: string): void {
  if (memory.accountKey !== null && memory.accountKey !== accountKey) memory.values = new Map();
  if (memory.projectId !== projectId) memory.values = new Map();
  memory.accountKey = accountKey;
  memory.projectId = projectId;
}

const slot = (kind: Kind, viewKey: string) => `${kind}:${viewKey}`;

/** Réglages gardés pour (compte, projet, vue) ; `undefined` : rien de gardé, ou compte pas encore lu. */
export function readDisplay<T>(kind: Kind, projectId: string, accountKey: string | null, viewKey: string): T | undefined {
  if (accountKey === null) return undefined;
  align(projectId, accountKey);
  return memory.values.get(slot(kind, viewKey)) as T | undefined;
}

/** Garde les réglages ; compte pas encore lu : rien n'est gardé. */
export function writeDisplay<T>(kind: Kind, projectId: string, accountKey: string | null, viewKey: string, value: T): void {
  if (accountKey === null) return;
  align(projectId, accountKey);
  memory.values.set(slot(kind, viewKey), value);
}

/**
 * Réglages d'une vue, repris de la mémoire à chaque rendu (une instance d'écran réutilisée d'un projet à l'autre ne garde donc
 * rien de l'ancien) ; avant la lecture du compte, ils ne vivent que dans l'instance (et pour ce projet seulement).
 */
export function useDisplay<T extends object>(kind: Kind, projectId: string, viewKey: string, defaults: T): [T, (next: T) => void] {
  const scope = useCurrentPerson();
  const [, setTick] = useState(0);
  const [local, setLocal] = useState<{ projectId: string; viewKey: string; value: T } | null>(null);
  const kept = readDisplay<T>(kind, projectId, scope.accountKey, viewKey);
  const value = scope.accountKey === null ? (local && local.projectId === projectId && local.viewKey === viewKey ? local.value : defaults) : (kept ?? defaults);
  const set = (next: T) => {
    if (scope.accountKey === null) setLocal({ projectId, viewKey, value: next });
    else writeDisplay(kind, projectId, scope.accountKey, viewKey, next);
    setTick((t) => t + 1);
  };
  return [value, set];
}
