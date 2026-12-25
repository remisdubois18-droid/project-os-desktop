/**
 * Liste des fichiers du projet du dossier partagé (F2, UC-42 partiel), lus par le programme à part (`shared/project-list.ts`) : **les en-têtes seulement** (les 64 premiers Kio de
 * chaque fichier), jamais le corps. Le dossier est une entrée hostile : toute personne qui y écrit peut y préparer un nom, un
 * lien, un tube ou un fichier truqué. Règles : parcours itératif asynchrone et borné en entrées (`LIST_MAX_ENTRIES`), noms
 * portables seulement, fichiers ordinaires seulement (jamais un lien, un dossier ni un tube), ouverture non bloquante, en-tête
 * borné, 200 fichiers lus au plus (les plus récents), silence borné (`LIST_TIMEOUT_MS`) ; un dossier qui ne répond pas est dit
 * **injoignable**, jamais vide ; un dossier trop rempli est dit **trop rempli**. Aucune écriture, aucun témoin, aucun programme.
 * Chaque en-tête est lu par l'ouverture sûre de l'aperçu (`read.ts` `openRegularFile`, D-227 point 2) : le fichier lui-même
 * (dernier élément du chemin) n'est pas lu à travers un lien, sur toutes les plates-formes, **sauf sous Windows** un échange,
 * entre le relevé et l'ouverture, vers une cible de même taille et de même date (risque résiduel ratifié, D-227 point 1).
 * Dossiers du chemin (D229-DOSSIER-RESERVE, décision du propriétaire sur D-226 point 7, option (a)) : l'identité du dossier
 * réservé (pas un lien, volume, numéro de fichier ; règle dans `shared.ts` `sameReserved`) est relevée au contrôle
 * (`inspectReserved`), puis de nouveau **après** la lecture des en-têtes (`reservedChanged`) : remplacé entre-temps par un lien
 * de dossier (jonction sous Windows), un fichier ou un autre dossier, déplacé ou retiré — ou le dossier partagé lui-même
 * remplacé —, le dossier est dit **injoignable** et aucune entrée n'est rendue ; une jonction que Node suit (cible qui n'est
 * pas une lettre de lecteur, sous Windows) est vue au contrôle par la place du dossier (`atItsPlace`). Risque restant, ratifié par le propriétaire :
 * un échange suivi d'une remise en place du même dossier pendant la lecture n'est pas vu (Node n'offre pas `openat`). Les
 * bornes, le lecteur d'en-tête, ses crochets (`noFollow`, `beforeOpen`) et les relevés du dossier réservé (`reservedIo`)
 * sont injectés par les essais, jamais lus d'une variable d'environnement.
 */
import { join } from 'node:path';
import type { ProjectFileList, ProjectFileListEntry } from '../../../core/contracts/api/projectfile';
import { LIST_MAX_ENTRIES, LIST_MAX_FILES, LIST_TIMEOUT_MS } from '../../../core/contracts/project-file';
import { displayText, listEntryState, listFailureState, migrationSides } from '../../../core/domain/project-file';
import type { Actor } from '../../../core/contracts/entities';
import type { WorkspaceSession } from '../../workspace/session';
import { sharedFolders } from '../../shared/folders';
import { locationOf } from '../../shared/location';
import { NotRegularFile, readHeaderOf, type Listing, type ListSeams } from '../../shared/project-list';
import { down, inspectReserved, silentText } from './shared';
import { isOpenableHere } from './older-file';
import { relayInspection } from './relay';
import { makeJudge, signatureView } from './judge';
import type { SecretStore } from '../../app/secrets';

export { NotRegularFile, readHeaderOf };

export interface ListInternals extends ListSeams {
  maxEntries?: number;
  maxFiles?: number;
  /** Silence toléré ; le délai court de nouveau à chaque fichier lu. */
  timeoutMs?: number;
  /** Profil de ce poste : sans lui, aucune offre n'est dite « pour vous » (l'adressage se juge sur lui). */
  profile?: Actor;
  /** Coffre du poste (vue du module), lu **sans rien créer ni déverrouiller** : sert à reconnaître les fichiers de ce poste. Absent : aucun fichier n'est dit « de ce poste » (échec sûr). */
  secrets?: SecretStore;
}

/** L'offre d'une entrée, vue de ce poste (l'en-tête n'est pas couvert par le code de contrôle : indication, recoupée à l'aperçu). */
function relayOfSummary(session: WorkspaceSession, h: Parameters<typeof relayInspection>[1], profile: Actor | undefined): ProjectFileListEntry['summary'] extends infer S ? (S extends { relay: infer R } ? R : never) : never {
  const r = relayInspection(session, h, profile ?? { id: '', name: '' });
  return r.offer === null ? null : { ...r.offer, addressedToMe: profile ? r.addressedToMe : false, alreadyTaken: r.alreadyTaken, motiveRequired: r.motiveRequired };
}

const EMPTY = { entries: [], ignored: 0, truncatedList: 0, tooManyEntries: false } as const;

export async function listProjectFiles(session: WorkspaceSession, internals: ListInternals = {}): Promise<ProjectFileList> {
  const { maxEntries = LIST_MAX_ENTRIES, maxFiles = LIST_MAX_FILES, timeoutMs = LIST_TIMEOUT_MS, readHeader, noFollow, beforeOpen, reservedIo } = internals;
  const seams: ListSeams = { readHeader, noFollow, beforeOpen, reservedIo };

  const state = await inspectReserved(session.db, reservedIo);
  if (state.kind === 'none') return { folder: { state: 'none', path: null, message: null }, ...EMPTY, entries: [] };
  if (state.kind === 'unreachable') return { folder: { state: 'unreachable', path: state.path, message: state.message }, ...EMPTY, entries: [] };
  if (state.kind === 'absent') return { folder: { state: 'ready', path: state.path, message: null }, ...EMPTY, entries: [] };
  const { folder, path } = state;
  const unreachable = (message: string): ProjectFileList => ({ folder: { state: 'unreachable', path, message }, ...EMPTY, entries: [] });

  let listing: Listing;
  try {
    const answer = await sharedFolders.run(locationOf(folder), folder, 'listReserved', { path, identity: state.identity, maxEntries, maxFiles, seams }, { silenceMs: timeoutMs });
    // Le dossier ne répond pas : jamais « vide ».
    if ('silent' in answer) return unreachable(silentText(folder, timeoutMs));
    listing = answer.value;
  } catch {
    return unreachable(`Le dossier partagé « ${folder} » ne peut pas être lu : vérifiez qu’il est accessible, puis réessayez.`);
  }
  if ('changed' in listing) return unreachable(down(folder, listing.changed));

  // L'état de signature se juge sur l'en-tête seul : jamais un corps lu pour la liste, jamais de clé créée ni de déverrouillage.
  const judge = makeJudge(session, internals.secrets);
  const mine = session.db.all<{ id: string }>('SELECT id FROM _migrations').map((m) => m.id);
  const entries = listing.files.map((f): ProjectFileListEntry => {
    const base = { path: join(path, f.name), fileName: f.name, modifiedAt: new Date(f.mtimeMs).toISOString(), size: f.size };
    const without = { signature: null, compat: null, alreadyHere: false, summary: null };
    if ('unreadable' in f) return { ...base, status: 'unreadable', ...without };
    if ('tooBig' in f) return { ...base, status: 'too-big', ...without };
    if ('refused' in f) return { ...base, status: listFailureState(f.refused), ...without };
    const h = f.header;
    return {
      ...base,
      status: listEntryState(f.headerBytes, h, f.size),
      signature: signatureView(judge(h), h),
      compat: isOpenableHere(mine, h.schema.migrations) ? 'same' : migrationSides(mine, h.schema.migrations),
      alreadyHere: !!session.db.get('SELECT 1 AS x FROM projects WHERE id = ?', h.project.id),
      summary: {
        projectId: displayText(h.project.id),
        name: displayText(h.project.name),
        code: displayText(h.project.code),
        status: displayText(h.project.status),
        createdAt: displayText(h.createdAt),
        createdBy: { id: displayText(h.createdBy.id), name: displayText(h.createdBy.name) },
        workspaceName: displayText(h.origin.workspaceName),
        events: h.history.events,
        counts: h.counts,
        bodySha256: h.body.sha256,
        relay: relayOfSummary(session, h, internals.profile),
      },
    };
  });
  return { folder: { state: 'ready', path, message: null }, entries, ignored: listing.ignored, truncatedList: listing.truncated, tooManyEntries: listing.tooMany };
}
