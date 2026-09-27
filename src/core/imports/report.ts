/** Compte rendu d'un lot d'import (UC-06) : texte CSV lisible par un tableur (séparateur `;`). */
import type { ImportBatchDetail, ImportOutcome } from '../contracts/api/imports';
import { csvLines } from '../domain/csv';

export const OUTCOME_LABELS: Record<ImportOutcome, string> = {
  created: 'Créé',
  updated: 'Mis à jour',
  unchanged: 'Inchangé',
  skipped: 'Ignoré',
  error: 'En erreur',
};

export function reportRows(batch: ImportBatchDetail): string[][] {
  const head = [
    ['Compte rendu d’import'],
    ['Fichier', batch.fileName],
    ['Empreinte SHA-256', batch.fileSha256 ?? ''],
    ['Importé par', batch.createdBy],
    ['Le', batch.createdAt],
    ['Type', batch.typeLabel],
    ...(Object.keys(OUTCOME_LABELS) as ImportOutcome[]).map((k) => [OUTCOME_LABELS[k], String(batch.counts[k])]),
    ...(batch.decisionConfirmation
      ? [['Décisions importées comme prises', String(batch.decisionConfirmation.count), `confirmées par ${batch.decisionConfirmation.confirmedBy} le ${batch.decisionConfirmation.confirmedAt}`]]
      : []),
    ...(batch.revertedAt ? [['Annulé le', batch.revertedAt], ['Annulé par', batch.revertedBy ?? ''], ['Motif', batch.revertReason ?? '']] : []),
    [],
    ['Ligne', 'Résultat', 'Référence', 'Titre', 'Message'],
  ];
  return [...head, ...batch.rows.map((r) => [String(r.line), OUTCOME_LABELS[r.outcome], r.ref ?? '', r.title, r.message ?? ''])];
}

export function reportCsv(batch: ImportBatchDetail): string {
  return csvLines(reportRows(batch), ';');
}
