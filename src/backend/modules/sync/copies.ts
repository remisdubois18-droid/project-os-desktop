/**
 * Port `stationCopies` fourni par le module `sync` (lot L5-3, REP-20261009-0930 point 2) : lecture seule des
 * documents `item` et `project` détenus par le poste dans `sync_copy_documents` (table propre au poste, écrite
 * par la synchronisation seule — lot L2-f). Chaque document est relu et validé par le schéma du protocole 2 ;
 * une ligne illisible, ou dont l'identifiant porté par le document ne s'accorde pas à la clé de la ligne,
 * refuse la lecture (`INTERNAL` : donnée corrompue — jamais une absence silencieuse, même règle que
 * `meetings.guestCopies`). Sans la table (espace dont le module `sync` n'est pas monté) : aucune copie.
 * Aucune écriture : le port ne lit que les copies détenues, jamais les tables réelles.
 */
import { PosError } from '../../../core/contracts/errors';
import {
  partialItemDocumentSchema,
  partialProjectDocumentSchema,
  type PartialItemDocument,
  type PartialProjectDocument,
} from '../../../core/sync';
import type { WorkspaceSession } from '../../workspace/session';
import type { StationCopiesPorts } from '../types';

interface CopyRow {
  id: string;
  document: string;
}

/** Vrai si la table des copies existe (elle n'est posée que par le module `sync`, migration `sync.0014`). */
function hasCopyTable(session: WorkspaceSession): boolean {
  return session.db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'sync_copy_documents'`) !== undefined;
}

function row(session: WorkspaceSession, kind: 'item' | 'project', id: string): CopyRow | undefined {
  if (!hasCopyTable(session)) return undefined;
  return session.db.get<CopyRow>('SELECT id, document FROM sync_copy_documents WHERE kind = ? AND id = ?', kind, id);
}

function rows(session: WorkspaceSession, kind: 'item' | 'project'): CopyRow[] {
  if (!hasCopyTable(session)) return [];
  return session.db.all<CopyRow>('SELECT id, document FROM sync_copy_documents WHERE kind = ? ORDER BY id', kind);
}

function itemDocument(row: CopyRow): PartialItemDocument {
  let doc: PartialItemDocument;
  try {
    doc = partialItemDocumentSchema.parse(JSON.parse(row.document));
  } catch {
    throw new PosError('INTERNAL', `Une copie d’élément reçue est illisible sur ce poste (${row.id}).`, { itemId: row.id });
  }
  if (doc.id !== row.id) throw new PosError('INTERNAL', `Une copie d’élément reçue est incohérente sur ce poste (${row.id}).`, { itemId: row.id });
  return doc;
}

function projectDocument(row: CopyRow): PartialProjectDocument {
  let doc: PartialProjectDocument;
  try {
    doc = partialProjectDocumentSchema.parse(JSON.parse(row.document));
  } catch {
    throw new PosError('INTERNAL', `Une copie de projet reçue est illisible sur ce poste (${row.id}).`, { projectId: row.id });
  }
  if (doc.projectId !== row.id) throw new PosError('INTERNAL', `Une copie de projet reçue est incohérente sur ce poste (${row.id}).`, { projectId: row.id });
  return doc;
}

export const stationCopiesPorts: StationCopiesPorts = {
  projectCopy(session, projectId) {
    const r = row(session, 'project', projectId);
    return r ? projectDocument(r) : null;
  },
  projectCopies(session) {
    return rows(session, 'project').map(projectDocument);
  },
  itemCopy(session, itemId) {
    const r = row(session, 'item', itemId);
    return r ? itemDocument(r) : null;
  },
  itemCopies(session, projectId) {
    return rows(session, 'item')
      .map(itemDocument)
      .filter((doc) => doc.projectId === projectId);
  },
};
