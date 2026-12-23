/**
 * Fichier d'un don ou d'un retour quand le dossier partagé se tait (D-490). La ligne de relais reste : le projet est donné, jamais
 * « à moitié ». Son fichier est gardé dans le carnet du poste et déposé au retour du dossier, sous le même nom. Sans cela, un fichier
 * apparu au retour ferait tenir le même projet par deux personnes.
 */
import { PosError } from '../../../core/contracts/errors';
import { pendingWritesOf, type PendingLine, type PendingWrites, type Settled } from '../../workspace/pending-writes';
import { withPassage } from '../../workspace/passage';
import { documentsFolderOf } from '../../workspace/integrity';
import type { WorkspaceSession } from '../../workspace/session';
import { sharedFolders } from '../../shared/folders';
import { RELAY_TABLE, type RelayRow } from './relay';
import { DEPOSIT_MODE, inspectReserved, reservedPathOf } from './shared';

export const RELAY_LINE = 'relay';
/** Nom, dans la ligne du carnet, du fichier à déposer. */
export const RELAY_CONTENT = 'fichier';

/** Ce qu'il faut pour compléter la ligne de relais et écrire la trace, même après un redémarrage. */
export type RelayNote = { act: 'give' | 'return'; rowId: string; projectId: string; to: string | null; until: string | null };
type RelayFile = { fileName: string; bodySha256: string; events: number };
export type RelayLineData = RelayNote & RelayFile;

const NO_COMPLETE = 'Le projet est donné, mais la ligne du don n’a pas pu être complétée : elle sera signalée comme « fichier non écrit ».';
const TRACES = {
  give: { action: 'relay_given', summary: 'Projet donné depuis ce poste', missing: 'Le projet est donné, mais la trace de ce don n’a pas pu être écrite dans l’historique.' },
  return: { action: 'relay_handed_back', summary: 'Projet rendu depuis ce poste', missing: 'Le projet est rendu, mais la trace de ce retour n’a pas pu être écrite dans l’historique.' },
};

/** Le fichier est écrit : complète la ligne de relais, puis écrit la trace (propre au poste). Rend les avertissements ; ne lève pas. */
export function completeRelay(session: WorkspaceSession, note: RelayNote, { fileName, bodySha256, events }: RelayFile): string[] {
  const warnings: string[] = [];
  try {
    session.tx(() => session.db.run(`UPDATE ${RELAY_TABLE} SET file_name = ?, file_body_sha256 = ? WHERE id = ?`, fileName, bodySha256, note.rowId));
  } catch {
    warnings.push(NO_COMPLETE);
  }
  const { action, summary, missing } = TRACES[note.act];
  try {
    session.tx(() =>
      session.record({
        projectId: note.projectId,
        entityKind: 'project_relay_out',
        entityId: note.rowId,
        action,
        // Résumé fixe : le nom du destinataire et la date vont dans `changes`, jamais dans un texte qui se lit sans le droit de lire l'objet.
        data: { summary, bodySha256, events },
        changes:
          note.act === 'give'
            ? [
                { field: 'recipient', before: null, after: note.to },
                { field: 'until', before: null, after: note.until },
              ]
            : [{ field: 'returnedTo', before: null, after: note.to }],
      }),
    );
  } catch {
    warnings.push(missing);
  }
  return warnings;
}

const relayRow = (session: WorkspaceSession, data: RelayLineData) =>
  session.db.get<Pick<RelayRow, 'state' | 'closed_reason' | 'file_name'>>(`SELECT state, closed_reason, file_name FROM ${RELAY_TABLE} WHERE id = ?`, data.rowId);

/** Main reprise, projet effacé, retour refait ou autre dossier choisi entre-temps : ce fichier n'est plus attendu. */
function isWanted(session: WorkspaceSession, line: PendingLine): boolean {
  const data = line.data as unknown as RelayLineData;
  const r = relayRow(session, data);
  return !line.erased && r !== undefined && r.file_name === null && (data.act === 'give' ? r.state === 'open' : r.closed_reason === 'handed_back') && documentsFolderOf(session.db) === line.folder;
}

/** Effacé maintenant, ce projet n'arriverait jamais à la personne qui l'attend, et ne serait plus nulle part. */
export function requireRelayGone(session: WorkspaceSession, projectId: string): void {
  if (!pendingWritesOf(session).waiting((l) => l.kind === RELAY_LINE && (l.data as unknown as RelayLineData).projectId === projectId && isWanted(session, l))) return;
  throw new PosError('CONFLICT', 'Le fichier de ce projet attend encore de partir vers le dossier partagé. Reprenez la main sur ce projet, ou attendez que ce fichier soit parti. Rien n’a été effacé.');
}

/** Au retour du dossier : dépose le fichier si la ligne de relais l'attend toujours, sinon retire celui qui aurait été posé. */
export async function settleRelayFile(session: WorkspaceSession, line: PendingLine, writes: PendingWrites): Promise<Settled> {
  const data = line.data as unknown as RelayLineData;
  const wanted = () => isWanted(session, line);
  const row = () => relayRow(session, data);
  if (row()?.file_name === data.fileName) return 'settled';
  if (!writes.reachable(line)) return 'keep';
  if (wanted()) {
    const state = await inspectReserved(session.db);
    if (state.kind !== 'ready' && state.kind !== 'absent') return 'keep';
    // Le même chemin peut mener ailleurs (disque retiré, lecteur relié à un autre partage) : le fichier irait à d'autres personnes, ou à aucune.
    if (!(await writes.sameRoot(line))) return 'keep';
    const placed = await place(session, line, writes, data.fileName);
    await writes.outsideBatch();
    if (placed && wanted()) {
      completeRelay(session, data, data);
      return row()?.file_name === data.fileName ? 'settled' : 'keep';
    }
  }
  return writes.undoFiles(line);
}

/** `false` : un autre fichier porte ce nom ; il n'est jamais remplacé. */
async function place(session: WorkspaceSession, line: PendingLine, writes: PendingWrites, name: string): Promise<boolean> {
  const file = line.files[0]!;
  const dir = reservedPathOf(line.folder);
  const deposit = () =>
    withPassage(session.info.directory, async (source) => {
      await writes.restore(line, RELAY_CONTENT, source);
      return sharedFolders.ask(line.location, line.folder, 'depositNew', { source, dir, name, temp: file.temp, mode: DEPOSIT_MODE, create: true });
    });
  let done = await deposit();
  if (done === 'taken') {
    const seen = await sharedFolders.ask(line.location, line.folder, 'readWhole', { path: file.path, target: null });
    if (!('code' in seen) && seen.content.sha256 === file.sha256) return true;
    // Place retenue par un dépôt arrêté avant la fin (`placeNew`), ou fichier d'une autre personne : `undo` les distingue.
    if ((await writes.undoFiles(line)) === 'settled') done = await deposit();
  }
  return done === 'written';
}
