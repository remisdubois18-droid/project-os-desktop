/**
 * Fin de prêt (F3B partie B, UC-42 partiel ; D-87 (3)) : `projectfile.endNotices` calcule, depuis les **en-têtes** du dossier
 * partagé (aucun corps lu, aucun fichier écrit), les messages « rendu » et « repris » des prêts ouverts de ce poste ;
 * `projectfile.dismissEndNotice` ferme un message d'un clic en l'écrivant aux **réglages du poste** (aucune migration, aucune
 * ligne de l'espace). Rien ne ferme le prêt, rien ne change un nombre ni un rappel (D-66, D-69). Un dossier qui ne répond pas, un
 * espace d'équipe ou une personne sans prêt ouvert : aucun message, aucune lecture inutile, aucune erreur au lancement.
 */
import { createHash } from 'node:crypto';
import { PosError } from '../../../core/contracts/errors';
import type { ProjectEndNotices } from '../../../core/contracts/api/projectfile';
import type { Actor } from '../../../core/contracts/entities';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { END_NOTICE_ID, endNoticesOf, type EndEntry, type EndRelay } from '../../../core/domain/relay-end';
import type { SecretStore } from '../../app/secrets';
import type { AppSettingsStore } from '../../app/settings';
import { END_NOTICES_CLOSED_MAX } from '../../app/settings';
import type { WorkspaceSession } from '../../workspace/session';
import { readOwnSigner } from './signature';
import { listProjectFiles, type ListInternals } from './list';
import { RELAY_TABLE, type RelayRow } from './relay';
import { isTeamSpace, refusal } from './service';

interface Input {
  session: WorkspaceSession;
  settings: AppSettingsStore;
  profile: Actor;
  /** Coffre du poste (vue du module), lu sans rien créer : sert à juger la signature des en-têtes. Absent : aucun fichier n'est reconnu, donc aucun message (échec sûr). */
  secrets?: SecretStore;
}

function openGaveRelays(session: WorkspaceSession): Array<RelayRow & { project_name: string | null }> {
  try {
    return session.db.all(
      `SELECT r.*, p.name AS project_name FROM ${RELAY_TABLE} r LEFT JOIN projects p ON p.id = r.project_id
       WHERE r.state = 'open' AND r.role = 'gave' ORDER BY r.opened_at DESC, r.rowid DESC`,
    );
  } catch {
    return []; // très ancien espace sans table de relais : rien à dire
  }
}

/** Identifiant (opaque) du message neutre : forme fixe, dérivé à sens unique des signataires inconnus actuels, jamais montré. */
const UNKNOWN_NOTICE_ID = /^unknown:[0-9a-f]{16}$/;
const unknownNoticeId = (fingerprints: readonly string[]): string =>
  `unknown:${createHash('sha256').update([...new Set(fingerprints)].sort().join('\n')).digest('hex').slice(0, 16)}`;

export async function endNotices(input: Input, internals: ListInternals = {}): Promise<ProjectEndNotices> {
  const { session, settings, profile } = input;
  if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
  const rows = openGaveRelays(session);
  const relays: EndRelay[] = rows.map((r) => ({
    id: r.id,
    projectId: r.project_id,
    projectName: r.project_name ?? 'ce projet',
    offerId: r.offer_id,
    counterpartName: r.counterpart_name,
    stateEvents: r.state_events,
  }));
  let entries: EndEntry[];
  let unknownIds: string[] = [];
  try {
    const list = await listProjectFiles(session, { ...internals, profile, ...(input.secrets ? { secrets: input.secrets } : {}) });
    if (list.folder.state !== 'ready') return { notices: [] };
    // F1B (D-88) : un message « rendu » ou « repris » ne s'appuie que sur un fichier signé par ce poste ou par une personne reconnue ;
    // un en-tête forgé, non signé ou signé par un inconnu ne fabrique jamais de message.
    // F3C (D-129) : un fichier d'une personne non reconnue (état `unknown` seul, ni `invalid` ni `unsigned`) ne produit qu'un indicateur neutre.
    // Coffre verrouillé ou inutilisable : ce poste ne peut pas reconnaître ses propres fichiers, ils paraîtraient « inconnus » à tort.
    // Dans ce cas (ou sans coffre à consulter) aucun message neutre : échec sûr, jamais une fausse alerte.
    const own = input.secrets ? readOwnSigner(input.secrets).state : 'unavailable';
    if (own === 'ready' || own === 'none') unknownIds = list.entries.flatMap((e) => (e.signature?.state === 'unknown' ? [e.signature.fingerprint ?? e.fileName] : []));
    entries = list.entries.filter((e) => e.signature?.state === 'mine' || e.signature?.state === 'recognized');
  } catch {
    return { notices: [] }; // jamais une erreur au lancement
  }
  const data = settings.get();
  const names = [profile.name, ...data.nameHistory.map((h) => h.name)];
  const closed = new Set(data.endNoticesClosed[session.info.id] ?? []);
  const notices = rows.length === 0 ? [] : endNoticesOf(relays, entries, { id: profile.id, names }, closed);
  const unknownId = unknownIds.length > 0 ? unknownNoticeId(unknownIds) : null;
  const unknownFile = unknownId !== null && !closed.has(unknownId) ? { unknownFile: { id: unknownId } } : {};
  return { ...unknownFile, notices: notices.map((n) => ({ id: n.id, kind: n.kind, projectId: n.projectId, projectName: n.projectName, fromName: n.fromName, text: n.text })) };
}

/**
 * Ferme un message : forme de l'identifiant vérifiée, prêt de ce poste connu ; **le dossier n'est pas relu** (un dossier injoignable
 * ne fait jamais échouer « Fermer »). Refus en entier, réglages inchangés, pour tout identifiant hors forme, trop long ou d'un
 * prêt qui n'est pas celui de ce poste.
 */
export function dismissEndNotice(input: Input & { id: string }): { id: string } {
  const { session, settings, id } = input;
  if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
  const stale = new PosError('VALIDATION', 'Ce message n’existe pas ou n’est plus à fermer.');
  if (UNKNOWN_NOTICE_ID.test(id)) return closeNotice(settings, session.info.id, id); // F3C : message neutre, aucun prêt à vérifier
  if (id.length > 120 || !END_NOTICE_ID.test(id)) throw stale;
  const relayId = id.slice(0, 36);
  if (!UUID_PATTERN.test(relayId)) throw stale;
  let known = false;
  try {
    known = !!session.db.get(`SELECT 1 AS x FROM ${RELAY_TABLE} WHERE id = ? AND role = 'gave'`, relayId);
  } catch {
    known = false;
  }
  if (!known) throw stale;
  return closeNotice(settings, session.info.id, id);
}

function closeNotice(settings: AppSettingsStore, space: string, id: string): { id: string } {
  settings.update((draft) => {
    const list = draft.endNoticesClosed[space] ?? [];
    if (!list.includes(id)) draft.endNoticesClosed[space] = [...list, id].slice(-END_NOTICES_CLOSED_MAX);
  });
  return { id };
}
