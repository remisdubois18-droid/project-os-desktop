/** Libellés français du module Connecteurs (UC-39). */
import type {
  ConnectorFieldChange,
  ConnectorFileOutcome,
  ConnectorKind,
  ConnectorMaster,
  ConnectorResolution,
  ConnectorRowDecision,
  ConnectorRowKind,
  ConnectorRowStatus,
  ConnectorSummary,
} from '../../../core/contracts/api/connectors';
import { SOURCE_REMOTE_KINDS } from '../../../core/contracts/api/connectors';
import { PROVIDED_DESCRIPTORS } from '../../../core/connectors/descriptors/index';

export const SYNC_KIND_LABELS: Record<ConnectorKind, string> = { spreadsheet: 'Tableur d’échange (CSV ou Excel)', calendar: 'Agenda (ICS)' };

export const SYNC_MASTER_LABELS: Record<ConnectorMaster, string> = { project: 'Project OS', file: 'Fichier' };

/** Genre d'une connexion à un outil (source REST ou standard) : la lecture n'écrit rien ; le renvoi (D-589) est un geste à part. */
export const SOURCE_KIND_LABEL = 'Connexion à un outil';

/**
 * Vocabulaire de la liste et de la fiche d'une connexion : celui d'un outil quand le transport est `webdav` et le genre
 * une source (le test de `ConnectionForm.tsx` et `ConnectionAccess.tsx`), celui d'un fichier ou d'un agenda sinon.
 */
export function connectionFacts(c: Pick<ConnectorSummary, 'kind' | 'transport' | 'remote' | 'calendar' | 'spreadsheet'>) {
  const isSource = c.transport === 'webdav' && (SOURCE_REMOTE_KINDS as readonly string[]).includes(c.remote?.kind ?? '');
  const incoming = c.calendar?.direction === 'incoming';
  return {
    isSource,
    genre: isSource ? SOURCE_KIND_LABEL : incoming ? 'Agenda entrant (ICS)' : SYNC_KIND_LABELS[c.kind],
    columnHeader: isSource ? 'Donnée de l’outil' : 'Colonne du fichier',
    master: (m: ConnectorMaster): string => (isSource && m === 'file' ? SOURCE_MASTER_LABEL : SYNC_MASTER_LABELS[m]),
    idLegend: incoming
      ? 'UID exact, fichier en lecture seule'
      : isSource
        ? 'identifiant de chaque enregistrement de l’outil'
        : `colonne des références : « ${c.spreadsheet?.idColumn ?? ''} »`,
  };
}

/** Ce qui est relié, en une ligne : le nom de l'outil, ou le genre et le nom du fichier. */
export function connectedTo(c: Pick<ConnectorSummary, 'kind' | 'transport' | 'remote' | 'calendar' | 'spreadsheet' | 'fileName'>): string {
  const f = connectionFacts(c);
  if (!f.isSource) return `${f.genre} — « ${c.fileName} »`;
  return PROVIDED_DESCRIPTORS.find((d) => d.id === c.remote?.source?.descriptor)?.label ?? f.genre;
}

export const SYNC_STATUS_LABELS: Record<ConnectorRowStatus, string> = {
  update: 'À synchroniser',
  create: 'À ajouter',
  remove: 'À retirer',
  unchanged: 'Inchangée',
  conflict: 'Conflit à trancher',
  error: 'En erreur',
  signal: 'Signalée',
  skip: 'Ignorée',
};

export const SYNC_STATUS_TONES: Record<ConnectorRowStatus, string> = {
  update: 'info',
  create: 'success',
  remove: 'warning',
  unchanged: 'neutral',
  conflict: 'warning',
  error: 'danger',
  signal: 'warning',
  skip: 'neutral',
};

export const SYNC_ROW_KIND_LABELS: Record<ConnectorRowKind, string> = {
  linked: 'Ligne reliée',
  matched: 'Ligne rapprochée',
  new_in_file: 'Nouvelle ligne du fichier',
  new_in_project: 'Nouvel objet de Project OS',
  missing_in_file: 'Ligne disparue du fichier',
  deleted_in_project: 'Objet supprimé dans Project OS',
  event: 'Événement',
};

/** Source entrante : la ligne vient de l'outil, pas d'un fichier. */
export const SOURCE_ROW_KIND_LABELS: Partial<Record<ConnectorRowKind, string>> = {
  new_in_file: 'Nouvelle ligne de l’outil',
  missing_in_file: 'Ligne disparue de l’outil',
};

export const SYNC_DECISION_LABELS: Record<ConnectorRowDecision, string> = {
  create: 'Créer l’objet dans Project OS',
  skip: 'Ignorer pour cette fois',
  add: 'Ajouter la ligne au fichier',
  keep: 'Ne rien faire (signalé à nouveau)',
  restore_row: 'Remettre la ligne dans le fichier',
  delete_item: 'Supprimer l’objet dans Project OS',
  unlink: 'Ne plus synchroniser cet objet',
  remove_row: 'Retirer la ligne du fichier',
  link: 'Relier la ligne à cet objet',
};

export const SYNC_RESOLUTION_LABELS: Record<ConnectorResolution, string> = {
  project: 'Garder la valeur de Project OS',
  file: 'Prendre la valeur du fichier',
  ignore: 'Ignorer (rien n’est écrit)',
};

/** Source entrante (tranche CF-Ta) : la source tient la place du fichier (maître d'un champ, choix d'un conflit). */
export const SOURCE_MASTER_LABEL = 'Source';
export const SOURCE_RESOLUTION_LABELS: Record<'file' | 'ignore', string> = { file: 'Prendre la valeur de la source', ignore: SYNC_RESOLUTION_LABELS.ignore };

export const SYNC_DIRECTION_LABELS: Record<ConnectorFieldChange['direction'], string> = {
  to_project: 'vers Project OS',
  to_file: 'vers le fichier',
  conflict: 'conflit',
  none: 'identique',
  error: 'valeur illisible',
};

/** Issue d'un échec pour le fichier (NOUVEAU-J3-1) : le projet n'est jamais modifié par un échec. */
export const SYNC_FAILURE_LABELS: Record<ConnectorFileOutcome, string> = {
  intact: 'Échec : rien n’a été modifié',
  rewritten: 'Échec : projet inchangé, fichier réécrit',
  created: 'Échec : projet inchangé, fichier créé',
};
