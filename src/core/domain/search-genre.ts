/**
 * Chantier U3 de l'audit du 18/12/2026 (GES-03, TRV-02) — **genre et état** d'un élément, ajoutés au texte cherché : on retrouve
 * un risque en tapant « risque » ou « risques », une décision en tapant « décision », ce qui est « en retard », « bloqué » ou
 * « à faire ». Tout vient de la méthode du projet (nom du type au singulier et au pluriel, libellé de l'état) : aucun mot métier
 * n'est écrit ici, sauf « En retard », calculé comme le tableau de bord (élément ouvert dont l'échéance est passée).
 *
 * Fonction pure, servie au service de recherche (jour connu : retard exact) et à l'index en mémoire (`today` nul : tout élément
 * ouvert qui a une échéance porte « En retard », l'index ne rend que des candidats, le service tranche avec le jour).
 */
import type { FieldValues } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { isIsoDate } from './dates';
import { findState } from './method-model';

/** Mot de l'état calculé « en retard » (comme la colonne du tableau de bord). */
export const SEARCH_LATE_TEXT = 'En retard';

/**
 * Texte du genre et de l'état d'un élément : « Risque Risques À traiter En retard ». `late` faux : jamais « En retard » (une réunion
 * passée n'est pas en retard). `today` nul : « En retard » dès qu'une échéance existe (sur-ensemble, voir l'en-tête).
 */
export function itemGenreText(def: MethodDefinition, type: ObjectTypeDef, stateKey: string | null, values: FieldValues | null, today: string | null, late = true): string {
  const workflow = type.workflow ? def.workflows.find((w) => w.key === type.workflow) : undefined;
  const state = findState(workflow, stateKey);
  const parts = [type.label, type.pluralLabel, state?.label ?? ''];
  const open = !state || state.category === 'todo' || state.category === 'active';
  const dueKey = type.roles?.due;
  const due = dueKey && values ? values[dueKey] : undefined;
  if (late && open && isIsoDate(due) && (today === null || due < today)) parts.push(SEARCH_LATE_TEXT);
  return parts.filter((p) => p !== '').join(' ');
}
