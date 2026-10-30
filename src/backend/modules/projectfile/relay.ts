/**
 * Relais d'un projet (F3, UC-42 partiel) : accès à la table `project_relays` (propre au poste) et lecture de l'état des
 * relais de ce poste. Aucune écriture dans ce fichier à ce stade ; les transitions (donner, rendre, reprendre la main,
 * prolonger) viennent aux étapes suivantes. Lecture seule, refusée en espace d'équipe.
 */
import type { ProjectFileGivePreview, ProjectFileGiven, ProjectFileOfferView, ProjectFileRelayInspection, ProjectRelayView } from '../../../core/contracts/api/projectfile';
import type { Actor } from '../../../core/contracts/entities';
import { PROJECT_FILE_PHRASES, type ProjectFileHeader } from '../../../core/contracts/project-file';
import type { RelayClosedReason, RelayKind, RelayRole, RelayState } from '../../../core/contracts/project-relay';
import { newId } from '../../../core/domain/ids';
import { displayText } from '../../../core/domain/project-file';
import { canGive, isAddressedTo, judgeRecipient, judgeUntil, motiveRequired, parseRelayOffer, relayDue } from '../../../core/domain/project-relay';
import type { RelayOffer } from '../../../core/contracts/project-relay';
import { dueText } from '../../../core/domain/relay-text';
import { documentsFolderOf } from '../../workspace/integrity';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule } from '../types';
import { fabricateProjectFile, isTeamSpace, refusal } from './service';
import { depositProject, type DepositInternals, type DepositRelay } from './shared';

export const RELAY_TABLE = 'project_relays';

export interface RelayRow {
  id: string;
  project_id: string;
  role: RelayRole;
  kind: RelayKind;
  state: RelayState;
  closed_reason: RelayClosedReason | null;
  offer_id: string;
  counterpart_id: string | null;
  counterpart_name: string | null;
  until_date: string | null;
  opened_at: string;
  closed_at: string | null;
  state_head_event_id: string | null;
  state_events: number | null;
  state_rows_sha256: string | null;
  file_name: string | null;
  file_body_sha256: string | null;
  motive: string | null;
}

/** Le relais ouvert d'un projet sur ce poste (au plus un : index unique partiel). */
export function openRelayOf(session: WorkspaceSession, projectId: string): RelayRow | null {
  return session.db.get<RelayRow>(`SELECT * FROM ${RELAY_TABLE} WHERE project_id = ? AND state = 'open'`, projectId) ?? null;
}

/** Ligne qui porte un dernier état commun : celle désignée par `inReplyTo` (son `offer_id`), sinon la plus récente. */
export function commonStateRelay(session: WorkspaceSession, projectId: string, inReplyTo?: string | null): RelayRow | null {
  if (inReplyTo) {
    return session.db.get<RelayRow>(`SELECT * FROM ${RELAY_TABLE} WHERE project_id = ? AND offer_id = ? AND state_rows_sha256 IS NOT NULL ORDER BY opened_at DESC, rowid DESC LIMIT 1`, projectId, inReplyTo) ?? null;
  }
  return session.db.get<RelayRow>(`SELECT * FROM ${RELAY_TABLE} WHERE project_id = ? AND state_rows_sha256 IS NOT NULL ORDER BY opened_at DESC, rowid DESC LIMIT 1`, projectId) ?? null;
}

/** Jour AAAA-MM-JJ du poste (l'horloge de la session, injectée dans les essais). */
export function todayOf(session: WorkspaceSession): string {
  return session.now().slice(0, 10);
}

/** Les relais de ce poste, ouverts d'abord (les plus récents en tête), avec l'échéance calculée d'après le jour de ce poste. */
export function listRelays(session: WorkspaceSession): ProjectRelayView[] {
  const today = todayOf(session);
  const rows = session.db.all<RelayRow & { project_name: string | null }>(
    `SELECT r.*, p.name AS project_name FROM ${RELAY_TABLE} r LEFT JOIN projects p ON p.id = r.project_id
     ORDER BY (r.state = 'open') DESC, r.opened_at DESC, r.rowid DESC`,
  );
  return rows.map((r) => {
    const due = r.state === 'open' ? relayDue(r.until_date, today) : { state: 'none' as const, days: 0 };
    return {
      id: r.id,
      projectId: r.project_id,
      projectName: displayText(r.project_name ?? ''),
      role: r.role,
      kind: r.kind,
      state: r.state,
      closedReason: r.closed_reason,
      counterpartName: r.counterpart_name === null ? null : displayText(r.counterpart_name),
      until: r.until_date,
      openedAt: r.opened_at,
      closedAt: r.closed_at,
      due: { ...due, text: dueText(due, r.until_date) },
      fileWritten: r.file_name !== null,
    };
  });
}

/* ------------------------------------------------------------------ Donner (F3) ------------------------------- */

const GIVEN_SUMMARY = 'Projet donné depuis ce poste';
const NO_TRACE = 'Le projet est donné, mais la trace de ce don n’a pas pu être écrite dans l’historique.';
const NO_COMPLETE = 'Le projet est donné, mais la ligne du don n’a pas pu être complétée : elle sera signalée comme « fichier non écrit ».';
const NOT_PLAIN = 'Le fichier du projet est en clair : toute personne qui peut le lire lit tout le projet. Confirmez que vous voulez un fichier en clair pour continuer.';

export interface GiveInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  profile: Actor;
  projectId: string;
  plain?: boolean | undefined;
  to?: string | null | undefined;
  until?: string | null | undefined;
}

/** Contrôles communs à l'aperçu et au don, du moins cher au plus cher ; rien n'est écrit. Rend le relais ouvert éventuel. */
function checkGiftable(session: WorkspaceSession, projectId: string): { open: RelayRow | null; closesHolding: boolean } {
  if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
  const project = session.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', projectId);
  if (!project) throw refusal('NOT_FOUND', null, 'Ce projet n’existe pas dans cet espace.');
  // La phrase de l'écran est celle de la table, jamais celle de la fabrication.
  if (project.deleted_at) throw refusal('VALIDATION', 'in_trash', PROJECT_FILE_PHRASES.in_trash);
  const open = openRelayOf(session, projectId);
  const verdict = canGive(open === null ? null : { role: open.role, kind: open.kind, state: open.state });
  if (!verdict.ok) throw refusal('VALIDATION', verdict.reason, PROJECT_FILE_PHRASES[verdict.reason]);
  return { open, closesHolding: verdict.closesHolding };
}

/** Ce qui voyagerait dans un don : mêmes contrôles que le don, le fichier est fabriqué en mémoire et n'est pas écrit. */
export async function givePreview(input: Omit<GiveInput, 'to' | 'until' | 'plain'>): Promise<ProjectFileGivePreview> {
  const { session } = input;
  const { closesHolding } = checkGiftable(session, input.projectId);
  const f = await fabricateProjectFile({ session, modules: input.modules, profile: input.profile, projectId: input.projectId, plain: true }, {}, () => {
    if (documentsFolderOf(session.db) === null) throw refusal('VALIDATION', 'folder_not_set', PROJECT_FILE_PHRASES.folder_not_set);
  });
  return { projectId: f.project.id, projectName: displayText(f.project.name), size: f.size, counts: f.counts, events: f.events, head: f.head, warnings: f.warnings, notCarried: f.notCarried, closesHolding };
}

/**
 * Donne le projet. Ordre : contrôles (rien n'est écrit tant qu'ils ne sont pas tous passés), fabrication en mémoire, **ligne de
 * relais ouverte** (une transaction, avec l'état commun), **fichier** (règles de F2), complétion de la ligne, **trace** (propre
 * au poste, transaction à part). Dérogation à la règle 2 de `docs/CONTRACTS.md` §2, limitée à ce geste : un fichier ne s'écrit
 * pas dans une transaction SQLite et un événement ne se retire pas, donc l'événement vient après le fichier.
 */
export async function giveProject(input: GiveInput, internals: DepositInternals = {}): Promise<ProjectFileGiven> {
  const { session } = input;
  if (input.plain !== true) throw refusal('VALIDATION', null, NOT_PLAIN);
  const { open, closesHolding } = checkGiftable(session, input.projectId);
  const until = judgeUntil(input.until ?? null, todayOf(session));
  if (!until.ok) throw refusal('VALIDATION', 'date_invalid', PROJECT_FILE_PHRASES.date_invalid);
  const recipient = judgeRecipient(input.to);
  if (!recipient.ok) throw refusal('VALIDATION', 'recipient_invalid', PROJECT_FILE_PHRASES.recipient_invalid);
  const kind: 'lend' | 'transfer' = until.value === null ? 'transfer' : 'lend';
  const relayId = newId();
  const db = session.db;
  let openedAt = '';

  const relay: DepositRelay = {
    kind: 'give',
    relayId,
    offer: {
      kind: 'give',
      relayId,
      from: { id: input.profile.id, name: input.profile.name },
      to: recipient.value === null ? null : { name: recipient.value },
      until: until.value,
      inReplyTo: null,
      takeover: open?.kind === 'takeover',
    },
    open: (f) => {
      openedAt = session.now();
      session.tx(() => {
        // L'index unique ne permet qu'un relais ouvert : l'ancienne ligne tenue se ferme dans la même transaction.
        if (closesHolding && open) db.run(`UPDATE ${RELAY_TABLE} SET state = 'closed', closed_reason = 'handed_on', closed_at = ? WHERE id = ?`, openedAt, open.id);
        db.run(
          `INSERT INTO ${RELAY_TABLE} (id, project_id, role, kind, state, offer_id, counterpart_name, until_date, opened_at, state_head_event_id, state_events, state_rows_sha256)
           VALUES (?, ?, 'gave', ?, 'open', ?, ?, ?, ?, ?, ?, ?)`,
          relayId,
          input.projectId,
          kind,
          relayId,
          recipient.value,
          until.value,
          openedAt,
          f.common!.headEventId,
          f.common!.events,
          f.common!.rowsSha256,
        );
      });
    },
    abort: () => {
      try {
        session.tx(() => {
          db.run(`DELETE FROM ${RELAY_TABLE} WHERE id = ?`, relayId);
          if (closesHolding && open) db.run(`UPDATE ${RELAY_TABLE} SET state = 'open', closed_reason = NULL, closed_at = NULL WHERE id = ?`, open.id);
        });
      } catch {
        /* la compensation ne masque pas la cause de l'échec */
      }
    },
    written: (fileName, f) => {
      const warnings: string[] = [];
      try {
        session.tx(() => db.run(`UPDATE ${RELAY_TABLE} SET file_name = ?, file_body_sha256 = ? WHERE id = ?`, fileName, f.bodySha256, relayId));
      } catch {
        warnings.push(NO_COMPLETE);
      }
      try {
        session.tx(() =>
          session.record({
            projectId: input.projectId,
            entityKind: 'project_relay_out',
            entityId: relayId,
            action: 'relay_given',
            // Résumé fixe : le nom du destinataire et la date vont dans `changes`, jamais dans un texte qui se lit sans le droit de lire l'objet.
            data: { summary: GIVEN_SUMMARY, bodySha256: f.bodySha256, events: f.events },
            changes: [
              { field: 'recipient', before: null, after: recipient.value },
              { field: 'until', before: null, after: until.value },
            ],
          }),
        );
      } catch {
        warnings.push(NO_TRACE);
      }
      return warnings;
    },
  };

  const deposited = await depositProject({ session, modules: input.modules, profile: input.profile, projectId: input.projectId, plain: true, relay }, internals);
  return { ...deposited, relayId, kind, until: until.value, to: recipient.value };
}

/* ------------------------------------------------------------------ Lire une offre (F3) ------------------------- */

/** Offre d'un en-tête, recoupée avec sa tête d'historique ; `null` : fichier ordinaire. Rien n'est exécuté. */
export const offerOf = (header: Pick<ProjectFileHeader, 'relay' | 'history'>): RelayOffer | null => parseRelayOffer(header.relay, header.history.head?.eventId ?? null);

/** Identifiants d'offre des relais ouverts **par ce poste** : un retour qui y répond est attendu (pas de motif). */
export function ownOfferIds(session: WorkspaceSession): Set<string> {
  return new Set(session.db.all<{ offer_id: string }>(`SELECT offer_id FROM ${RELAY_TABLE} WHERE role = 'gave'`).map((r) => r.offer_id));
}

/** Ce poste a-t-il déjà repris ce don (une ligne `holds` porte l'identifiant de l'offre) ? Jamais rejoué. */
export function alreadyTaken(session: WorkspaceSession, relayId: string): boolean {
  return !!session.db.get(`SELECT 1 AS x FROM ${RELAY_TABLE} WHERE role = 'holds' AND offer_id = ?`, relayId);
}

export function offerView(offer: RelayOffer): ProjectFileOfferView {
  return {
    kind: offer.kind,
    relayId: offer.relayId,
    fromName: displayText(offer.from.name),
    toName: offer.to === null ? null : displayText(offer.to.name),
    until: offer.until,
    inReplyTo: offer.inReplyTo,
    takeover: offer.takeover,
  };
}

/** Ce que l'offre d'un fichier veut dire pour ce poste : adressage, motif requis, déjà repris. */
export function relayInspection(session: WorkspaceSession, header: Pick<ProjectFileHeader, 'relay' | 'history'>, profile: Actor): ProjectFileRelayInspection & { offerRaw: RelayOffer | null } {
  const offer = offerOf(header);
  return {
    offerRaw: offer,
    offer: offer === null ? null : offerView(offer),
    addressedToMe: offer !== null && isAddressedTo(offer, profile),
    motiveRequired: motiveRequired(offer, profile, ownOfferIds(session)),
    alreadyTaken: offer !== null && offer.kind === 'give' && alreadyTaken(session, offer.relayId),
  };
}
