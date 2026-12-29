/**
 * Déroulé préparé depuis une vague de déploiement (D-819) : une étape par ligne de la vague encore à faire, l'une après l'autre, avec son
 * responsable. Le déroulé est une copie du moment : il ne change ni la vague ni ses lignes, et ne suit pas leurs changements.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType, roleValue } from '../domain/method-model';
import { RUNSHEET_STEPS_MAX, RUNSHEET_TITLE_MAX, type PreparedStep } from '../runsheets/model';
import { rolloutRows } from './compute';
import { resolveRolloutConfig } from './config';

/** Durée proposée pour une ligne : la personne l'ajuste ensuite, étape par étape. */
export const WAVE_STEP_MIN = 30;

/** Étapes tirées des lignes de la vague, dans l'ordre des grilles puis des références ; `total` les compte toutes, au-delà du plafond aussi. */
export function waveSteps(def: MethodDefinition, items: readonly Item[], waveId: string): { steps: PreparedStep[]; total: number } {
  const { config } = resolveRolloutConfig(def);
  const rows = (config?.grids ?? []).flatMap((grid) =>
    // Le jour ne dit que le retard : il ne compte pas ici.
    grid.waveField === undefined ? [] : rolloutRows(def, grid, items, '').filter((r) => r.item.fields[grid.waveField!] === waveId && !r.finished && !r.cancelled),
  );
  const steps = rows.slice(0, RUNSHEET_STEPS_MAX).map(({ item }, i): PreparedStep => {
    const who = roleValue(findType(def, item.typeKey), 'assignee', item.fields);
    return {
      title: item.title.length > RUNSHEET_TITLE_MAX ? `${item.title.slice(0, RUNSHEET_TITLE_MAX - 1).trimEnd()}…` : item.title,
      assignee: typeof who === 'string' && who.trim() !== '' ? who.trim() : null,
      offsetMin: i * WAVE_STEP_MIN,
      durationMin: WAVE_STEP_MIN,
    };
  });
  return { steps, total: rows.length };
}
