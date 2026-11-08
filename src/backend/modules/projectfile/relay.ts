/**
 * Relais d'un projet (F3, UC-42 partiel) : accès à la table `project_relays` (propre au poste) et lecture de l'état des
 * relais de ce poste. Aucune écriture dans ce fichier à ce stade ; les transitions (donner, rendre, reprendre la main,
 * prolonger) viennent aux étapes suivantes. Lecture seule, refusée en espace d'équipe.
 */
import type { ProjectFileGivePreview, ProjectFileGiven, ProjectFileHandedBack, ProjectRelayChanged, ProjectFileOfferView, ProjectFileRelayInspection, ProjectRelayView } from '../../../core/contracts/api/projectfile';
import type { Actor } from '../../../core/contracts/entities';
import type { WorkcalProjectCalendar } from '../../../core/contracts/api/workcal';
import { PROJECT_FILE_PHRASES, type ProjectFileHeader } from '../../../core/contracts/project-file';
import type { RelayClosedReason, RelayKind, RelayRole, RelayState } from '../../../core/contracts/project-relay';
import { toIsoDate } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { displayText } from '../../../core/domain/project-file';
import { canExtend, canGive, canHandBack, canRedoReturn, canReclaim, isAddressedTo, judgeMotive, judgeRecipient, judgeUntil, motiveRequired, parseRelayOffer, relayDue, type RelayDays } from '../../../core/domain/project-relay';
import type { RelayOffer } from '../../../core/contracts/project-relay';
import { dueText } from '../../../core/domain/relay-text';
import { documentsFolderOf } from '../../workspace/integrity';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule } from '../types';
import { fabricateProjectFile, isTeamSpace, refusal, type BuildInternals } from './service';
import { PLACEHOLDER_SIGNING } from './signature';
import { carriedStateOf, readCalendarOf } from '../workcal/read';
import { prepareLentCopy, previewLentCopy } from '../workcal/lent';
import type { SecretStore } from '../../app/secrets';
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

/**
 * Jour AAAA-MM-JJ **local** du poste : l'horloge de ce processus (`clockNow()`, injectée dans les essais), lue à l'heure locale
 * (`toIsoDate`), jamais le jour UTC ni l'heure d'origine d'un rejeu (CAL-j, Demande 5 ; précédent `ruleDayOf`, D-160).
 */
export function todayOf(session: WorkspaceSession): string {
  return toIsoDate(new Date(session.clockNow()));
}

/**
 * Les jours de travail qui comptent pour l'échéance du prêt d'un projet (CAL-j, D-136 Q1, Q4 (a), Q5 (a)), résolus **par le serveur** avec le nom `null` : jamais le nom de
 * la personne qui reçoit ni celui du compte du poste, donc jamais les jours d'une personne. Chez celui qui prête : les jours de l'équipe de ce poste ; chez celui qui tient le
 * projet par un prêt : les jours portés par le prêt (copie illisible : `null`, jours du calendrier ; jamais un repli sur les jours de l'emprunteur) ; prêt fait avant la mise à
 * jour : l'équipe du poste de l'emprunteur.
 */
function relayDaysOf(session: WorkspaceSession, projectId: string, today: string): RelayDays | null {
  try {
    const resolved = readCalendarOf(session.db, null, { asOf: today, projectId });
    return resolved.origin === 'person' ? null : { calendar: resolved.calendar, origin: resolved.origin };
  } catch {
    return null;
  }
}

/** Les relais de ce poste, ouverts d'abord (les plus récents en tête), avec l'échéance calculée d'après le jour de ce poste. */
export function listRelays(session: WorkspaceSession): ProjectRelayView[] {
  const today = todayOf(session);
  const rows = session.db.all<RelayRow & { project_name: string | null }>(
    `SELECT r.*, p.name AS project_name FROM ${RELAY_TABLE} r LEFT JOIN projects p ON p.id = r.project_id
     ORDER BY (r.state = 'open') DESC, r.opened_at DESC, r.rowid DESC`,
  );
  const seen = new Set<string>();
  // Une lecture des calendriers par projet au plus et par appel.
  const daysByProject = new Map<string, RelayDays | null>();
  const daysOf = (projectId: string): RelayDays | null => {
    if (!daysByProject.has(projectId)) daysByProject.set(projectId, relayDaysOf(session, projectId, today));
    return daysByProject.get(projectId) ?? null;
  };
  return rows.map((r) => {
    // Un prêt daté ouvert se compte en jours de travail ; un don définitif ou une reprise sans accord n'a pas de date de fin.
    const open = r.state === 'open';
    const counted = open && r.kind === 'lend' && r.until_date !== null;
    const computed = open ? relayDue(r.until_date, today, counted ? daysOf(r.project_id) : undefined) : { state: 'none' as const, days: 0 };
    // CAL-i : la ligne la plus récente d'un projet tenu par un prêt dit l'état de la copie des jours portée (sans date ni nom).
    const latest = !seen.has(r.project_id);
    seen.add(r.project_id);
    const workdays = latest && r.role === 'holds' && r.kind === 'lend' ? carriedStateOf(session.db, r.project_id) : null;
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
      // Champ par champ : `off` et `origin` de l'échéance (qui servent à la phrase) ne sortent jamais.
      due: { state: computed.state, days: computed.days, ...(computed.counted ? { counted: computed.counted } : {}), text: dueText(computed, r.until_date) },
      fileWritten: r.file_name !== null,
      ...(workdays !== null ? { workdays } : {}),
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
  /** Coffre du poste (vue du module) : le fichier donné est signé avec le sceau de ce poste. */
  secrets: SecretStore;
}

/** Contrôles communs à l'aperçu et au don, du moins cher au plus cher ; rien n'est écrit. Rend le relais ouvert éventuel. */
function checkGiftable(session: WorkspaceSession, projectId: string): { open: RelayRow | null; closesHolding: boolean } {
  if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
  const project = session.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', projectId);
  if (!project) throw refusal('NOT_FOUND', null, 'Ce projet n’existe pas dans cet espace.');
  // La phrase de l'écran est celle de la table, jamais celle de la fabrication.
  if (project.deleted_at) throw refusal('VALIDATION', 'in_trash', PROJECT_FILE_PHRASES.in_trash);
  const open = openRelayOf(session, projectId);
  // F3D (C8) : une copie rendue ne se donne pas depuis ce poste (Marie redeviendrait « celle qui a donné » et pourrait modifier).
  if (open === null && session.handedBack(projectId)) throw refusal('VALIDATION', 'handed_back_give', PROJECT_FILE_PHRASES.handed_back_give);
  const verdict = canGive(open === null ? null : { role: open.role, kind: open.kind, state: open.state });
  if (!verdict.ok) throw refusal('VALIDATION', verdict.reason, PROJECT_FILE_PHRASES[verdict.reason]);
  return { open, closesHolding: verdict.closesHolding };
}

/** Les noms de la copie montrés à l'écran passent par `displayText` (jamais un texte brut venu d'une donnée). */
const shownCopy = (c: WorkcalProjectCalendar): WorkcalProjectCalendar => ({ ...c, people: c.people.map((p) => ({ ...p, name: displayText(p.name) })) });

/** Ce qui voyagerait dans un don : mêmes contrôles que le don, le fichier est fabriqué en mémoire et n'est pas écrit. */
export async function givePreview(input: Omit<GiveInput, 'to' | 'until' | 'plain' | 'secrets'>, internals: BuildInternals = {}): Promise<ProjectFileGivePreview> {
  const { session } = input;
  const { closesHolding } = checkGiftable(session, input.projectId);
  const f = await fabricateProjectFile({ session, modules: input.modules, profile: input.profile, projectId: input.projectId, plain: true, signing: PLACEHOLDER_SIGNING }, internals, () => {
    if (documentsFolderOf(session.db) === null) throw refusal('VALIDATION', 'folder_not_set', PROJECT_FILE_PHRASES.folder_not_set);
  });
  return { projectId: f.project.id, projectName: displayText(f.project.name), size: f.size, counts: f.counts, events: f.events, head: f.head, warnings: f.warnings, notCarried: f.notCarried, closesHolding, workdays: shownCopy(previewLentCopy(session, input.projectId)) };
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
    // CAL-i : la copie des jours est écrite chez le prêteur (prêt) ou retirée (don définitif) avant la collecte ; rétablie sur tout échec qui suit.
    prepare: () => prepareLentCopy(session, input.projectId, until.value !== null),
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
          db.run('DELETE FROM project_relays WHERE id = ?', relayId); // table du poste, nommée en clair (compensation de sa propre ligne)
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

  const deposited = await depositProject({ session, modules: input.modules, profile: input.profile, projectId: input.projectId, plain: true, relay, secrets: input.secrets }, internals);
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
export function relayInspection(session: WorkspaceSession, header: Pick<ProjectFileHeader, 'relay' | 'history'>, profile: Actor): Omit<ProjectFileRelayInspection, 'mode' | 'update'> & { offerRaw: RelayOffer | null } {
  const offer = offerOf(header);
  return {
    offerRaw: offer,
    offer: offer === null ? null : offerView(offer),
    addressedToMe: offer !== null && isAddressedTo(offer, profile),
    motiveRequired: motiveRequired(offer, profile, ownOfferIds(session)),
    alreadyTaken: offer !== null && offer.kind === 'give' && alreadyTaken(session, offer.relayId),
  };
}

/* ------------------------------------------------------------------ Rendre, reprendre la main, prolonger (F3) ---- */

const HANDED_BACK_SUMMARY = 'Projet rendu depuis ce poste';
const RECLAIMED_SUMMARY = 'Main reprise sur un projet donné';
const EXTENDED_SUMMARY = 'Date de fin d’un prêt changée';

/** Trace propre au poste d'un acte local ; son échec ne défait pas l'acte (avertissement dit par l'appelant). */
function traceOut(session: WorkspaceSession, projectId: string, relayId: string, action: string, summary: string, changes: { field: string; before: unknown; after: unknown }[], data: Record<string, unknown> = {}): boolean {
  try {
    session.tx(() => session.record({ projectId, entityKind: 'project_relay_out', entityId: relayId, action, data: { summary, ...data }, changes }));
    return true;
  } catch {
    return false;
  }
}

export interface HandBackInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  profile: Actor;
  projectId: string;
  plain?: boolean | undefined;
  /** Coffre du poste (vue du module) : le retour est signé avec le sceau de ce poste. */
  secrets: SecretStore;
}

/**
 * Rend un projet prêté : écrit un fichier `return` (à l'offre vérifiée : `to` = la personne qui a prêté, `inReplyTo` = l'offre
 * du prêt), ferme la ligne `handed_back` et y met l'état commun, qui permettra de recevoir plus tard une mise à jour de l'autre.
 * Même ordre que le don : ligne, fichier, trace. Un projet déjà rendu (fichier écrit) donne `not_lent` et n'écrit rien. F3D (C7) : une
 * ligne rendue dont le fichier n'a pas été écrit peut être refaite : même état (la copie ne peut pas avoir changé), nouveau fichier de retour.
 */
export async function handBackProject(input: HandBackInput, internals: DepositInternals = {}): Promise<ProjectFileHandedBack> {
  const { session } = input;
  if (input.plain !== true) throw refusal('VALIDATION', null, NOT_PLAIN);
  if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
  const project = session.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', input.projectId);
  if (!project) throw refusal('NOT_FOUND', null, 'Ce projet n’existe pas dans cet espace.');
  if (project.deleted_at) throw refusal('VALIDATION', 'in_trash', PROJECT_FILE_PHRASES.in_trash);
  let open = openRelayOf(session, input.projectId);
  // C7 : sans ligne ouverte, la ligne la plus récente rendue sans fichier peut être refaite.
  let redo = false;
  if (open === null) {
    const latest = session.db.get<RelayRow>(`SELECT * FROM ${RELAY_TABLE} WHERE project_id = ? ORDER BY (state = 'open') DESC, opened_at DESC, rowid DESC LIMIT 1`, input.projectId) ?? null;
    if (latest && canRedoReturn({ role: latest.role, kind: latest.kind, state: latest.state, closedReason: latest.closed_reason, fileWritten: latest.file_name !== null })) {
      open = latest;
      redo = true;
    }
  }
  const verdict = redo ? { ok: true as const } : canHandBack(open === null ? null : { role: open.role, kind: open.kind, state: open.state });
  if (!verdict.ok || open === null) throw refusal('VALIDATION', 'not_lent', PROJECT_FILE_PHRASES.not_lent);
  const db = session.db;
  const relayId = newId();
  const closedAt = (): string => session.now();

  const relay: DepositRelay = {
    kind: 'return',
    relayId,
    offer: {
      kind: 'return',
      relayId,
      from: { id: input.profile.id, name: input.profile.name },
      to: open.counterpart_name === null ? null : { ...(open.counterpart_id ? { id: open.counterpart_id } : {}), name: open.counterpart_name },
      until: null,
      inReplyTo: open.offer_id,
      takeover: false,
    },
    open: (f) => {
      if (redo) {
        // L'état gardé par la ligne est celui du rendu : si l'état fabriqué est autre, rien n'est écrit.
        if (f.common!.headEventId !== open.state_head_event_id || f.common!.events !== open.state_events || f.common!.rowsSha256 !== open.state_rows_sha256) {
          throw refusal('VALIDATION', 'handed_back_redo', PROJECT_FILE_PHRASES.handed_back_redo);
        }
        return;
      }
      session.tx(() =>
        db.run(
          `UPDATE ${RELAY_TABLE} SET state = 'closed', closed_reason = 'handed_back', closed_at = ?, state_head_event_id = ?, state_events = ?, state_rows_sha256 = ? WHERE id = ? AND state = 'open'`,
          closedAt(),
          f.common!.headEventId,
          f.common!.events,
          f.common!.rowsSha256,
          open.id,
        ),
      );
    },
    abort: () => {
      if (redo) return; // la ligne n'a pas été touchée par `open`
      try {
        session.tx(() =>
          db.run(`UPDATE ${RELAY_TABLE} SET state = 'open', closed_reason = NULL, closed_at = NULL, state_head_event_id = ?, state_events = ?, state_rows_sha256 = ? WHERE id = ?`, open.state_head_event_id, open.state_events, open.state_rows_sha256, open.id),
        );
      } catch {
        /* la compensation ne masque pas la cause de l'échec */
      }
    },
    written: (fileName, f) => {
      const warnings: string[] = [];
      try {
        session.tx(() => db.run(`UPDATE ${RELAY_TABLE} SET file_name = ?, file_body_sha256 = ? WHERE id = ?`, fileName, f.bodySha256, open.id));
      } catch {
        warnings.push(NO_COMPLETE);
      }
      if (!traceOut(session, input.projectId, open.id, 'relay_handed_back', HANDED_BACK_SUMMARY, [{ field: 'returnedTo', before: null, after: open.counterpart_name }], { bodySha256: f.bodySha256, events: f.events })) warnings.push('Le projet est rendu, mais la trace de ce retour n’a pas pu être écrite dans l’historique.');
      return warnings;
    },
  };
  const deposited = await depositProject({ session, modules: input.modules, profile: input.profile, projectId: input.projectId, plain: true, relay, secrets: input.secrets }, internals);
  return { ...deposited, relayId, returnedTo: open.counterpart_name === null ? null : displayText(open.counterpart_name), alreadyHandedBack: false };
}

export interface ReclaimInput {
  session: WorkspaceSession;
  projectId: string;
  motive: string;
}

/** Reprendre la main : acte local sur la table (permis pour un projet supprimé, clos ou archivé et pour une ligne « fichier non écrit »). Le fichier donné reste. */
export function reclaimRelay(input: ReclaimInput): ProjectRelayChanged & { warnings: string[] } {
  const { session } = input;
  if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
  const open = openRelayOf(session, input.projectId);
  const verdict = canReclaim(open === null ? null : { role: open.role, kind: open.kind, state: open.state });
  if (!verdict.ok || open === null) throw refusal('VALIDATION', 'not_given', PROJECT_FILE_PHRASES.not_given);
  const motive = judgeMotive(input.motive);
  if (!motive.ok) throw refusal('VALIDATION', motive.reason, PROJECT_FILE_PHRASES[motive.reason]);
  session.tx(() =>
    session.db.run(`UPDATE ${RELAY_TABLE} SET state = 'closed', closed_reason = 'reclaimed', closed_at = ?, motive = ? WHERE id = ?`, session.now(), motive.value, open.id),
  );
  const warnings: string[] = [];
  if (!traceOut(session, input.projectId, open.id, 'relay_reclaimed', RECLAIMED_SUMMARY, [{ field: 'motive', before: null, after: motive.value }])) warnings.push('La main est reprise, mais la trace n’a pas pu être écrite dans l’historique.');
  return { relayId: open.id, projectId: input.projectId, fileName: open.file_name, until: open.until_date, warnings };
}

export interface ExtendInput {
  session: WorkspaceSession;
  projectId: string;
  until: string;
}

/** Prolonger : la date **de ce poste** seulement ; l'autre poste garde celle de l'offre qu'il a lue. */
export function extendRelay(input: ExtendInput): ProjectRelayChanged & { warnings: string[] } {
  const { session } = input;
  if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
  const open = openRelayOf(session, input.projectId);
  const verdict = canExtend(open === null ? null : { role: open.role, kind: open.kind, state: open.state }, open?.until_date != null);
  if (!verdict.ok || open === null) throw refusal('VALIDATION', verdict.ok ? 'not_lent' : verdict.reason, PROJECT_FILE_PHRASES[verdict.ok ? 'not_lent' : verdict.reason]);
  const until = judgeUntil(input.until, todayOf(session));
  if (!until.ok || until.value === null) throw refusal('VALIDATION', 'date_invalid', PROJECT_FILE_PHRASES.date_invalid);
  session.tx(() => session.db.run(`UPDATE ${RELAY_TABLE} SET until_date = ? WHERE id = ?`, until.value, open.id));
  const warnings: string[] = [];
  if (!traceOut(session, input.projectId, open.id, 'relay_extended', EXTENDED_SUMMARY, [{ field: 'until', before: open.until_date, after: until.value }])) warnings.push('La date est changée, mais la trace n’a pas pu être écrite dans l’historique.');
  return { relayId: open.id, projectId: input.projectId, fileName: open.file_name, until: until.value, warnings };
}
