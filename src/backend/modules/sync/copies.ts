/**
 * Port `stationCopies` fourni par le module `sync` (lot L5-3, REP-20261009-0930 point 2) : lecture seule des
 * documents `item` et `project` détenus par le poste dans `sync_copy_documents` (table propre au poste, écrite
 * par la synchronisation seule — lot L2-f). Chaque document est relu et validé par le schéma du protocole 2 ;
 * une ligne illisible, ou dont l'identifiant porté par le document ne s'accorde pas à la clé de la ligne,
 * refuse la lecture (`INTERNAL` : donnée corrompue — jamais une absence silencieuse, même règle que
 * `meetings.guestCopies`). Sans la table (espace dont le module `sync` n'est pas monté) : aucune copie.
 * Aucune écriture : le port ne lit que les copies détenues, jamais les tables réelles.
 *
 * Attribution des copies (fiche `uc08-visibilite`, tranche T1e, manque M1-e ; R-48 Q-4 : un poste partagé par
 * plusieurs comptes ne présente « que ce que lit le compte qui synchronise ») : le point remet ces copies au compte
 * titulaire du jeton du nœud (`sync_state.token_account`). Si un autre compte de l'espace est choisi sur ce poste,
 * elles ne sont pas les siennes et le port n'en rend **aucune** — même règle que les copies de réunion
 * (`meetings.guestCopies`, revue CTRL nº 9, M109-1) et que `requireTokenHolder` (`sync/service.ts`). Aucun compte
 * choisi (auteur = profil du poste) ou titulaire non encore confirmé (`token_account` absent) : copies rendues.
 * Effet voulu sur la garde d'écriture « copie reçue, en lecture seule » du noyau (`core/handlers.ts`), qui lit ce
 * port : pour cet autre compte, l'identifiant d'une copie n'existe pas sur ce poste (`NOT_FOUND`, comme un
 * identifiant inconnu — rien ne révèle la copie du titulaire) ; rien n'est écrit, avant comme après.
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

/**
 * Vrai si les copies détenues par ce poste sont celles du compte choisi (tranche T1e, M1-e) : titulaire du jeton
 * non confirmé (`token_account` absent), compte choisi titulaire du jeton, ou aucun compte de l'espace choisi
 * (auteur = profil du poste). Faux pour tout autre compte de l'espace choisi sur ce poste. Même test, sur les mêmes
 * tables, que `meetings.guestCopies` et `requireTokenHolder` (la fusion des trois tests en une fonction partagée
 * est proposée pour la prochaine tranche qui touche `sync/service.ts`).
 */
function copiesOfChosenAccount(session: WorkspaceSession): boolean {
  const holder = session.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'token_account'`);
  const holderId = holder ? ((JSON.parse(holder.value) as { id?: string } | null)?.id ?? null) : null;
  if (holderId === null || holderId === session.actor.id) return true;
  return session.db.get<{ x: number }>('SELECT 1 AS x FROM access_accounts WHERE id = ?', session.actor.id) === undefined;
}

function row(session: WorkspaceSession, kind: 'item' | 'project', id: string): CopyRow | undefined {
  if (!hasCopyTable(session) || !copiesOfChosenAccount(session)) return undefined;
  return session.db.get<CopyRow>('SELECT id, document FROM sync_copy_documents WHERE kind = ? AND id = ?', kind, id);
}

function rows(session: WorkspaceSession, kind: 'item' | 'project'): CopyRow[] {
  if (!hasCopyTable(session) || !copiesOfChosenAccount(session)) return [];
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
