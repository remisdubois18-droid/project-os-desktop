/**
 * Un relevé d'une connexion surveillée (D-1023) : lue sans passer pour la personne, et rien n'est appliqué, ni ici ni là-bas.
 */
import type { ConnectorsApi } from '../../../../core/contracts/api';
import type { AgendaAnalysis } from '../../../../core/contracts/api/connectors-agenda';
import type { ConnectorAnalysis } from '../../../../core/contracts/api/connectors';
import type { ConnectorsSanteResults } from '../../../../core/contracts/api/connectors-sante';
import { agendaMarks, enteredWindow } from '../../../../core/connectors/health';
import { isVaultLockedError, type SecretStore } from '../../../app/secrets';
import { checksumOf } from '../../../util/hash';
import { parseJson } from '../../../util/json';
import type { WorkspaceSession } from '../../../workspace/session';
import type { Handlers, ModuleContext } from '../../types';
import { mailInbox } from '../mail/handlers';
import { isOtherStationRefusal } from '../places';
import { checkRow, noteFailure, noteLook, noteLookedAt, noteOk, noteReadError, noteSeen, type CheckRow } from './store';

export type ConnectorHandlers = Handlers<keyof ConnectorsApi & string>;
export type BaseHandlers = Omit<ConnectorHandlers, keyof ConnectorsSanteResults>;

/** Analyse lue : un problème de réglage empêche la lecture de servir, un projet clôturé non. */
export function noteAnalysis(s: WorkspaceSession, a: ConnectorAnalysis): boolean {
  const { id, projectId } = a.connection;
  const failed = a.problems.length > 0 && !(a.file.exists && s.projects.get(projectId).status !== 'active');
  if (failed) noteFailure(s, 'connection', id, a.problems.join(' '));
  else noteOk(s, 'connection', id);
  return !failed;
}

/** Dernier état appliqué d'une connexion ; `null` : aucune synchronisation. */
const appliedSha = (s: WorkspaceSession, id: string): string | null =>
  s.db.get<{ sha: string | null }>("SELECT file_after AS sha FROM connector_syncs WHERE connection_id = ? AND outcome = 'applied' ORDER BY at DESC, rowid DESC LIMIT 1", id)?.sha ?? null;

/** Marque d'une connexion : l'état lu, s'il n'est pas le dernier appliqué. */
const connectionMarks = (s: WorkspaceSession, id: string, sha: string | null): string[] => (sha === null || sha === appliedSha(s, id) ? [] : [sha]);

export const seenAnalysis = (s: WorkspaceSession, a: ConnectorAnalysis): void => noteSeen(s, 'connection', a.connection.id, connectionMarks(s, a.connection.id, a.file.sha256));
export const seenAgenda = (s: WorkspaceSession, id: string, a: AgendaAnalysis): void => noteSeen(s, 'agenda', id, agendaMarks(a.rows, checksumOf), a.to);

export function vaultLocked(secrets: SecretStore): boolean {
  try {
    secrets.get('connectors/etat');
    return false;
  } catch (e) {
    return isVaultLockedError(e);
  }
}

/** L'agenda est lu avec le compte de la personne qui l'a relié : personne d'autre ne peut le vérifier ni le surveiller. */
export const ownAgendas = (s: WorkspaceSession): Set<string> => new Set(s.db.all<{ id: string }>('SELECT id FROM connector_agenda_connections WHERE owner_id = ?', s.actor.id).map((r) => r.id));

/** Lit une connexion surveillée et note ce qui a changé ; rend vrai si elle a été lue. Une erreur est notée, jamais levée. */
export async function lookAt(s: WorkspaceSession, base: BaseHandlers, ctx: ModuleContext, r: Pick<CheckRow, 'family' | 'target_id' | 'project_id'>): Promise<boolean> {
  const { family, target_id: id } = r;
  const { secrets } = ctx;
  try {
    if (r.project_id && s.projects.get(r.project_id).status !== 'active') return false;
    if (family === 'agenda') {
      if (vaultLocked(secrets)) return false;
      // Mise à jour en cours, ou faite pendant la lecture : ce relevé mêlerait l'avant et l'après.
      const lastRun = () => s.db.get<{ id: string }>('SELECT id FROM connector_agenda_runs WHERE connection_id = ? ORDER BY at DESC, rowid DESC LIMIT 1', id)?.id;
      const run = lastRun();
      if (base['connectors.agendaProgress']({ id })) return false;
      if (!s.db.get('SELECT 1 FROM connector_agenda_connections WHERE id = ? AND archived_at IS NULL AND owner_id = ?', id, s.actor.id)) return false;
      const a = await base['connectors.agendaAnalyse']({ id });
      if (s.isClosed || base['connectors.agendaProgress']({ id }) || lastRun() !== run) return false;
      noteOk(s, family, id);
      const known = checkRow(s, family, id)?.seen_to ?? null;
      noteLook(s, family, id, agendaMarks(a.rows, checksumOf), { counted: true, quiet: agendaMarks(enteredWindow(a.rows, known), checksumOf), to: a.to });
      return true;
    }
    if (family === 'mail') {
      if (vaultLocked(secrets)) return false;
      const account = () => s.db.get<{ imap: string }>("SELECT imap FROM connector_mail_accounts WHERE id = ? AND archived_at IS NULL AND imap <> 'null'", id)?.imap;
      const before = account();
      if (!before) return false;
      const seenNow = () => checkRow(s, family, id)?.seen ?? null;
      const seen = seenNow();
      const marks = await mailInbox(ctx).news(id, parseJson<string[] | null>(seen ?? 'null', null));
      // Dossier changé, ou liste lue par la personne pendant ce relevé : il parle de l'état d'avant.
      if (s.isClosed || account() !== before || seenNow() !== seen) return false;
      noteOk(s, family, id);
      noteLook(s, family, id, marks, { counted: true, quiet: marks.slice(0, 1) });
      return true;
    }
    const c = s.db.get<{ remote: string | null }>('SELECT remote FROM connector_connections WHERE id = ? AND archived_at IS NULL', id);
    // Coffre verrouillé : rien n'est demandé à la personne, la lecture attend. Un fichier du poste n'en a pas besoin.
    if (!c || (c.remote && vaultLocked(secrets))) return false;
    const a = await base['connectors.analyse']({ id });
    if (s.isClosed) return false;
    if (noteAnalysis(s, a)) noteLook(s, family, id, connectionMarks(s, id, a.file.sha256), { counted: false });
    else noteLookedAt(s, family, id);
    return true;
  } catch (e) {
    if (s.isClosed || isVaultLockedError(e)) return false;
    // Connexion pas choisie sur ce poste (D-1200) : la surveillance la laisse, sans la noter comme une panne.
    if (isOtherStationRefusal(e)) {
      noteLookedAt(s, family, id);
      return false;
    }
    noteReadError(s, family, id, e);
    noteLookedAt(s, family, id);
    return false;
  }
}
