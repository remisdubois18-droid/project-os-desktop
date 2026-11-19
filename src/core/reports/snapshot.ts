/**
 * Cliché d'un projet à la date d'un point d'avancement (BAO-7, UC-15). Noyau pur.
 *
 * Reprend `snapshotItems` des références (`src/core/domain/baselines.ts`, règle CH-12 : même filtre des éléments supprimés,
 * même échéance par `roleDate`) puis n'en garde que l'identifiant, la référence, le titre, le type, la **catégorie** d'état
 * et l'échéance : les champs (`fields`), la phase et la clé d'état sont retirés. Aucun nom de personne n'y entre.
 */
import { REPORT_SNAPSHOT_MAX, REPORT_TITLE_MAX, type ReportSnapshotItem } from '../contracts/api/reports';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { snapshotItems } from '../domain/baselines';
import { stateCategory } from '../domain/method-model';

export type SnapshotResult = { ok: true; snapshot: ReportSnapshotItem[] } | { ok: false; message: string };

const limit = new Intl.NumberFormat('fr-FR').format(REPORT_SNAPSHOT_MAX).replace(/\s/g, ' ');

/** Cliché des éléments non supprimés ; refus expliqué au-delà de 5 000 éléments. */
export function buildReportSnapshot(def: MethodDefinition, items: readonly Item[]): SnapshotResult {
  const kept = snapshotItems(def, [...items]);
  if (kept.length > REPORT_SNAPSHOT_MAX) {
    return { ok: false, message: `Le projet compte ${kept.length} éléments : un point d’avancement en garde ${limit} au plus. Rien n’a été enregistré.` };
  }
  return {
    ok: true,
    snapshot: kept.map((b) => ({
      id: b.id,
      ref: b.ref,
      title: b.title.length > REPORT_TITLE_MAX ? b.title.slice(0, REPORT_TITLE_MAX) : b.title,
      typeKey: b.typeKey,
      category: stateCategory(def, b.typeKey, b.state),
      due: b.due,
    })),
  };
}

/** Cliché réduit aux éléments que le lecteur lit **maintenant** (identifiants rendus par `items.list` sous ses droits). */
export function readableSnapshot(snapshot: readonly ReportSnapshotItem[], readable: ReadonlySet<string>): ReportSnapshotItem[] {
  return snapshot.filter((s) => readable.has(s.id));
}

/**
 * Borne d'une opération répliquée (même valeur que les références, `BaselineService.MAX_REPLICATED_BYTES`) : le poste n'envoie
 * jamais une opération plus grosse (`too-large`, gardée locale sans message). Un point dont l'opération `report.record`
 * dépasserait cette taille est **refusé avant écriture** en équipe journalisée, jamais créé sur un seul poste en silence.
 */
export const REPORT_MAX_REPLICATED_BYTES = 4 * 1024 * 1024;
const OPERATION_ENVELOPE_BYTES = 2048;

/** Octets de l'opération journalisée (paramètres en JSON, plus l'enveloppe). */
export function reportRecordBytes(params: unknown): number {
  return new TextEncoder().encode(JSON.stringify(params)).length + OPERATION_ENVELOPE_BYTES;
}

export function reportTooLargeMessage(bytes: number): string {
  return `Ce point d’avancement est trop volumineux pour être partagé avec l’équipe (${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo, limite 4 Mo) : le projet compte trop d’éléments aux titres longs. Rien n’a été enregistré.`;
}
