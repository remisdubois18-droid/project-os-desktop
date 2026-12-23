/**
 * Données propres au poste déclarées par les modules (`replication.stationTables`, `stationEventKinds`, …) : jamais dans un
 * fichier de projet. Audit du 2026-12-11 (D-312) : repris du module de synchronisation retiré de la V1.
 */
import { PosError } from '../../../core/contracts/errors';
import { isStationEvent } from '../../../core/journal/station-events';
import { isReservedFilesEntry, isShortNameAlias } from '../../workspace/layout';
import type { BackendModule } from '../types';

/**
 * Tables, dossiers et genres d'historique propres au poste déclarés par les modules (dédoublonnés, dans l'ordre des
 * modules). Le magasin des contenus n'est jamais un dossier propre au poste : sa déclaration est refusée, sans la casse et
 * sous ses alias de Windows (`isReservedFilesEntry`).
 */
export function stationDataOf(modules: readonly BackendModule[]): { tables: string[]; unservedTables: string[]; fileDirs: string[]; eventKinds: string[] } {
  const tables = new Set<string>();
  const unservedTables = new Set<string>();
  const fileDirs = new Set<string>();
  const eventKinds = new Set<string>();
  for (const m of modules) {
    for (const t of m.replication?.stationTables ?? []) tables.add(t);
    for (const t of m.replication?.unservedTables ?? []) unservedTables.add(t);
    for (const d of m.replication?.stationFileDirs ?? []) {
      if (isShortNameAlias(d)) throw new PosError('INTERNAL', `Dossier propre au poste refusé : « ${d} » : nom court de Windows (forme 8.3, \`~N\`) refusé au premier niveau de files/ (module ${m.id}).`);
      if (isReservedFilesEntry(d)) throw new PosError('INTERNAL', `Dossier propre au poste refusé : « ${d} » désigne le magasin des contenus de l’Espace de travail (module ${m.id}).`);
      fileDirs.add(d);
    }
    for (const k of m.replication?.stationEventKinds ?? []) eventKinds.add(k);
  }
  return { tables: [...tables], unservedTables: [...unservedTables], fileDirs: [...fileDirs], eventKinds: [...eventKinds] };
}

/** Vrai si une ligne d'historique est propre au poste : action propre au poste (`isStationEvent`) **ou** genre déclaré. */
export function isStationHistory(e: { action: string; entity_kind: string }, eventKinds: ReadonlySet<string>): boolean {
  return isStationEvent(e.action) || eventKinds.has(e.entity_kind);
}
