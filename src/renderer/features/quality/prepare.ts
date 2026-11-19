/**
 * « Préparer une campagne » et « Annuler » (chantier BAO-14 étape 2). Écritures par les méthodes existantes seulement :
 * `items.create` (une exécution par cas de test choisi, champs de lien remplis) ; `items.delete` pour annuler, après relecture
 * par `items.get` (modèle : `undoChange` de `projects/gantt/gantt-write.ts`). Une suppression met l'élément à la corbeille,
 * jamais une suppression définitive. L'historique du projet inscrit déjà chaque création et chaque suppression.
 *
 * Droits : sans droit acquis (`permission` autre que « oui ») sur `items.create` pour préparer, ou sur `items.delete` pour
 * annuler, aucun appel ne part (aucun refus inscrit au Journal en équipe).
 *
 * Un cas de test qui a déjà une exécution (non supprimée) dans la campagne n'en reçoit pas une seconde : il est passé et l'écran
 * le dit. Pour rejouer un cas de test dans la même campagne, la personne crée l'exécution elle-même.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { Item } from '../../../core/contracts/entities';
import type { QualityConfig } from '../../../core/quality/config';
import type { Decision } from '../../components/permissions';

export type QualityCall = <M extends ApiMethod>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

export interface PrepareResult {
  /** Exécutions créées (dans l'ordre), à garder pour « Annuler ». */
  created: Item[];
  /** Références des cas de test passés : ils ont déjà une exécution dans la campagne. */
  skipped: string[];
  /** Phrase d'échec ; les éléments déjà créés restent dans `created` et l'écran le dit. */
  error: string | null;
}

export interface UndoResult {
  removed: string[];
  /** Éléments laissés en place, avec la raison (modifiés depuis, déjà supprimés…). */
  kept: { ref: string; why: string }[];
  error: string | null;
}

const TITLE_MAX = 500;
export const NO_RIGHT = 'Vous n’avez pas le droit de créer des éléments dans ce projet.';
export const NO_DELETE_RIGHT = 'Vous n’avez pas le droit de supprimer des éléments dans ce projet : les exécutions créées restent en place.';
export const ALREADY_PREPARED = 'déjà dans la campagne, non ajouté';
export const CHANGED_SINCE = 'modifiée depuis sa création : elle n’est pas retirée';
export const ALREADY_GONE = 'déjà supprimée';

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Titre d'une exécution : référence et titre du cas de test. */
export function executionTitle(test: Pick<Item, 'ref' | 'title'>): string {
  return `${test.ref} — ${test.title}`.slice(0, TITLE_MAX);
}

/** Identifiants des cas de test qui ont déjà une exécution (non supprimée) dans la campagne. */
export function preparedTestIds(config: QualityConfig, executions: readonly Item[], campaignId: string): Set<string> {
  const exec = config.executions;
  const out = new Set<string>();
  if (!exec || !campaignId) return out;
  for (const e of executions) {
    if (e.deletedAt !== null || e.typeKey !== exec.typeKey || e.fields[exec.campaignField] !== campaignId) continue;
    const t = e.fields[exec.testField];
    if (typeof t === 'string' && t !== '') out.add(t);
  }
  return out;
}

/**
 * Crée une exécution par cas de test choisi, reliée à la campagne et au cas de test par les champs déclarés. `executions` :
 * exécutions visibles du projet ; un cas de test qui en a déjà une dans la campagne est passé (`skipped`).
 */
export async function prepareCampaign(
  call: QualityCall,
  decision: Pick<Decision, 'permission'>,
  a: { projectId: string; config: QualityConfig; campaignId: string; tests: readonly Item[]; executions: readonly Item[] },
): Promise<PrepareResult> {
  const exec = a.config.executions;
  if (decision.permission !== 'yes') return { created: [], skipped: [], error: NO_RIGHT };
  if (!exec) return { created: [], skipped: [], error: 'La méthode ne déclare pas d’exécutions.' };
  const already = preparedTestIds(a.config, a.executions, a.campaignId);
  const skipped = a.tests.filter((t) => already.has(t.id)).map((t) => t.ref);
  const created: Item[] = [];
  for (const test of a.tests.filter((t) => !already.has(t.id))) {
    try {
      created.push(
        await call('items.create', {
          projectId: a.projectId,
          typeKey: exec.typeKey,
          title: executionTitle(test),
          fields: { [exec.testField]: test.id, [exec.campaignField]: a.campaignId },
        }),
      );
    } catch (e) {
      return { created, skipped, error: `Arrêt à « ${test.ref} » : ${why(e)}.` };
    }
  }
  return { created, skipped, error: null };
}

/** Retire (corbeille) les exécutions créées, sauf celles modifiées depuis ; sans droit `items.delete` acquis, aucun appel. */
export async function undoPreparation(call: QualityCall, decision: Pick<Decision, 'permission'>, created: readonly Item[]): Promise<UndoResult> {
  const out: UndoResult = { removed: [], kept: [], error: null };
  if (decision.permission !== 'yes') return { ...out, error: NO_DELETE_RIGHT };
  for (const item of created) {
    try {
      const fresh = await call('items.get', { id: item.id });
      if (fresh.deletedAt) {
        out.kept.push({ ref: item.ref, why: ALREADY_GONE });
        continue;
      }
      if (fresh.rev !== item.rev) {
        out.kept.push({ ref: item.ref, why: CHANGED_SINCE });
        continue;
      }
      await call('items.delete', { id: item.id, rev: fresh.rev });
      out.removed.push(item.id);
    } catch (e) {
      out.error = `Arrêt à « ${item.ref} » : ${why(e)}.`;
      return out;
    }
  }
  return out;
}
