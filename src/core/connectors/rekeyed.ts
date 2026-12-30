/** Liens d'une source dont la dernière comparaison n'est pas connue : une valeur différente est à trancher, jamais remplacée d'office. */
import type { ConnectorSyncRow, SpreadsheetConfig } from '../contracts/api/connectors';

/**
 * Marqueur d'une base de lien dont la comparaison a été réinitialisée (`connectors.rekeyLinks`, CF-FINALISATION T1 = CF-Tb ;
 * fiche `connecteurs-familles` §2.20 point 7) : aucune empreinte de l'ancienne clé n'est plus comparable. **Lu seulement quand
 * `fingerprint` est donnée** (source entrante) : un tableur ou un agenda compare des valeurs, et « rekeyed » y est une valeur.
 */
export const REKEYED_BASE = 'rekeyed';

/** Lien d'un élément envoyé vers l'outil sans réponse (D-1268) : comme après un envoi abouti, rien n'est encore comparé. */
export const neverCompared = (itemId: string, fields: SpreadsheetConfig['fields']) => ({ itemId, rowKey: '', base: Object.fromEntries(fields.map((f) => [f.target, REKEYED_BASE])) });

/** Ce que la personne lit sur la ligne d'un tel élément. */
export function tellAwaited(row: Pick<ConnectorSyncRow, 'warnings' | 'changes'>, ref: string): void {
  row.warnings.unshift(`${ref} a été envoyé vers l’outil sans que sa réponse arrive : cet enregistrement, de même titre, est sans doute le sien. Il lui sera relié, rien n’est créé en double.`);
  for (const c of row.changes) if (c.direction === 'conflict') c.note = 'Cet élément n’a encore jamais été comparé à l’outil, et les deux valeurs diffèrent ; à arbitrer.';
}
