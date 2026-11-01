/**
 * Reprendre un fichier du projet (F3, UC-42 partiel) : un seul geste. Pour un projet **absent**, la logique d'`apply` crée le
 * projet dans une transaction, et un crochet interne y inscrit, tout ou rien, la ligne de relais `holds` et, pour une reprise
 * sans l'accord de l'ancien, l'événement de reprise (qui voyage avec le projet). La mise à jour d'un projet déjà présent est
 * `update.ts` (étape 6). Le motif est obligatoire sauf pour un don adressé à ce poste et le retour d'un relais de ce poste.
 */
import type { ProjectFileState, ProjectFileTaken } from '../../../core/contracts/api/projectfile';
import { PosError } from '../../../core/contracts/errors';
import { plural } from '../../../core/domain/text';
import type { Actor } from '../../../core/contracts/entities';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';
import type { RelayKind } from '../../../core/contracts/project-relay';
import { newId } from '../../../core/domain/ids';
import { displayText } from '../../../core/domain/project-file';
import { judgeMotive } from '../../../core/domain/project-relay';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule } from '../types';
import { applyProjectFile, type ApplyInternals } from './apply';
import { checkAfterUpdate, planUpdate, writeUpdate } from './update';
import { verifyProjectFile } from './verify';
import { fileError, type ReadFile } from './read';
import { RELAY_TABLE, alreadyTaken, relayInspection } from './relay';
import { isTeamSpace, refusal } from './service';

export interface TakeInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  profile: Actor;
  path: string;
  read: ReadFile;
  expected: { bodySha256: string; offerId: string | null; motiveRequired: boolean; signerFingerprint: string };
  motive?: string | undefined;
}

const TAKEN_OVER_SUMMARY = 'Projet repris sans l’accord de la personne qui le tenait';

/** Aides internes des essais (jamais lues d'une variable d'environnement). `afterVerify` : après l'aperçu, avant la transaction. */
export interface TakeInternals extends ApplyInternals {
  afterVerify?: () => void;
}

export async function takeProject(input: TakeInput, internals: TakeInternals = {}): Promise<ProjectFileTaken> {
  const { session, read, profile } = input;
  if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
  // Le fichier remplacé entre l'aperçu et la reprise est refusé (code de contrôle) ; l'en-tête, lui, n'est pas couvert par ce code.
  if (input.expected.bodySha256 !== read.bodySha256) throw fileError('altered');
  // Le signataire vu à l'aperçu : un autre fichier reconnu mis à la place, ou un en-tête resigné, est refusé.
  if (input.expected.signerFingerprint !== read.signer.fingerprint) throw fileError('offer_changed');
  const header = read.header;
  const P = header.project.id;
  const seen = relayInspection(session, header, profile);
  const offer = seen.offerRaw;
  if ((offer?.relayId ?? null) !== input.expected.offerId || seen.motiveRequired !== input.expected.motiveRequired) throw fileError('offer_changed');
  const present = session.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', P);
  if (present?.deleted_at) throw refusal('VALIDATION', 'in_trash', PROJECT_FILE_PHRASES.in_trash);
  // « Déjà repris par vous » est plus utile que « déjà présent » : un don repris n'est jamais rejoué.
  if (seen.alreadyTaken || (offer !== null && alreadyTaken(session, offer.relayId))) throw refusal('VALIDATION', 'already_taken', PROJECT_FILE_PHRASES.already_taken);

  let motive: string | null = null;
  if (seen.motiveRequired) {
    const judged = judgeMotive(input.motive);
    if (!judged.ok) throw refusal('VALIDATION', judged.reason, PROJECT_FILE_PHRASES[judged.reason]);
    motive = judged.value;
  }
  const withoutConsent = seen.motiveRequired;
  const kind: RelayKind = withoutConsent ? 'takeover' : offer?.until ? 'lend' : 'transfer';
  const relayId = newId();
  const from = offer ? { id: offer.from.id, name: offer.from.name } : { id: header.createdBy.id, name: header.createdBy.name };

  if (present) return updatePresent({ input, seen, motive, kind, relayId, from, withoutConsent, internals });

  const applied = await applyProjectFile(
    {
      session,
      modules: input.modules,
      profile,
      path: input.path,
      read,
      expectedSha256: input.expected.bodySha256,
      expectedSigner: input.expected.signerFingerprint,
      hooks: {
        afterReceived: ({ projectId, receivedSeq }) => {
          if (!withoutConsent) return receivedSeq;
          // L'événement de reprise voyage avec le projet : texte fixe, le motif et le nom de l'ancien vont dans `changes`.
          return session.record({
            projectId,
            entityKind: 'project_relay',
            entityId: relayId,
            action: 'relay_taken_over',
            data: { summary: TAKEN_OVER_SUMMARY },
            changes: [
              { field: 'motive', before: null, after: motive },
              { field: 'previousHolder', before: null, after: from.name },
            ],
          }).seq;
        },
        beforeIntegrity: ({ projectId }) => {
          session.db.run(
            `INSERT INTO ${RELAY_TABLE} (id, project_id, role, kind, state, offer_id, counterpart_id, counterpart_name, until_date, opened_at, motive)
             VALUES (?, ?, 'holds', ?, 'open', ?, ?, ?, ?, ?, ?)`,
            relayId,
            projectId,
            kind,
            offer?.relayId ?? relayId,
            from.id,
            from.name,
            kind === 'lend' ? (offer?.until ?? null) : null,
            session.now(),
            motive,
          );
        },
      },
    },
    internals,
  );
  return {
    ...applied,
    relayId,
    kind,
    until: kind === 'lend' ? (offer?.until ?? null) : null,
    fromName: displayText(from.name),
    withoutConsent,
    mode: 'created',
    update: null,
  };
}

interface UpdateArgs {
  input: TakeInput;
  seen: ReturnType<typeof relayInspection>;
  motive: string | null;
  kind: RelayKind;
  relayId: string;
  from: { id: string; name: string };
  withoutConsent: boolean;
  internals: TakeInternals;
}

const REFRESHED_SUMMARY = 'Projet mis à jour par un fichier du projet.';

/**
 * Mise à jour d'un projet déjà présent (étape 6) : jugée à l'aperçu puis **rejugée dans la transaction** (`planUpdate`), tout ou
 * rien. À la fin, les lignes de relais ouvertes de ce projet se ferment (`returned` : le fichier répond à ce relais ; `superseded`
 * sinon) et, pour un don, la ligne `holds` s'ouvre comme à la création.
 */
async function updatePresent(a: UpdateArgs): Promise<ProjectFileTaken> {
  const { input, seen, motive, kind, relayId, from, withoutConsent } = a;
  const { session, read, profile } = input;
  const P = read.header.project.id;
  const offer = seen.offerRaw;
  const verified = await verifyProjectFile({ session, modules: input.modules, profile, path: input.path, read, forUpdate: true });
  if (verified.inspection.blockers.length > 0) {
    const first = verified.inspection.blockers[0]!;
    throw new PosError('CONFLICT', first.message, { reason: first.reason, blockers: verified.inspection.blockers });
  }
  a.internals.afterVerify?.();
  const { header, body } = verified;
  let counts: Record<string, { inserted: number; modified: number; retired: number }> = {};
  let absence = verified.plan!.absence;
  let lineId = relayId;
  let cleared = 0;
  let methodAdded = false;
  try {
    session.tx(() => {
      // Rejugé ici : un autre appel a pu s'intercaler depuis l'aperçu.
      const planned = planUpdate({ session, modules: input.modules, header, body });
      if (planned.blockers.length > 0 || !planned.plan) {
        const first = planned.blockers[0]!;
        throw new PosError('CONFLICT', first.message, { reason: first.reason, blockers: planned.blockers });
      }
      const plan = planned.plan;
      counts = plan.counts;
      lineId = plan.line.id;
      absence = plan.absence;
      if (verified.inspection.method.status === 'to-add') {
        session.methods.importDefinition(body.method);
        methodAdded = true;
      }
      const result = writeUpdate({
        session,
        modules: input.modules,
        plan,
        projectId: P,
        authors: verified.inspection.authors,
        afterTable: a.internals.afterTable,
        trace: () => {
          const refreshed = session.record({
            projectId: P,
            entityKind: 'project_file',
            entityId: P,
            action: 'refreshed',
            data: { summary: REFRESHED_SUMMARY, bodySha256: read.bodySha256, originWorkspaceId: header.origin.workspaceId, authorId: header.createdBy.id, events: header.history.events, newEvents: plan.newEvents.length, counts: plan.counts, head: header.history.head },
          });
          if (!withoutConsent) return refreshed.seq;
          return session.record({
            projectId: P,
            entityKind: 'project_relay',
            entityId: relayId,
            action: 'relay_taken_over',
            data: { summary: TAKEN_OVER_SUMMARY },
            changes: [
              { field: 'motive', before: null, after: motive },
              { field: 'previousHolder', before: null, after: from.name },
            ],
          }).seq;
        },
      });
      cleared = result.cleared;
      const now = session.now();
      const replies = offer?.kind === 'return' ? offer.inReplyTo : null;
      session.db.run(
        `UPDATE ${RELAY_TABLE} SET state = 'closed', closed_at = ?, closed_reason = CASE WHEN id = ? THEN 'returned' ELSE 'superseded' END WHERE project_id = ? AND state = 'open'`,
        now,
        replies !== null ? plan.line.id : '',
        P,
      );
      if (offer?.kind === 'give') {
        session.db.run(
          `INSERT INTO ${RELAY_TABLE} (id, project_id, role, kind, state, offer_id, counterpart_id, counterpart_name, until_date, opened_at, motive)
           VALUES (?, ?, 'holds', ?, 'open', ?, ?, ?, ?, ?, ?)`,
          relayId,
          P,
          kind,
          offer.relayId,
          from.id,
          from.name,
          kind === 'lend' ? offer.until : null,
          now,
          motive,
        );
      }
      checkAfterUpdate(session);
    });
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', 'Le projet n’a pas pu être mis à jour : rien n’a été modifié.');
  }
  const files: Record<ProjectFileState, number> = { found: 0, 'size-differs': 0, missing: 0, unreachable: 0 };
  for (const f of verified.inspection.files) files[f.state] += 1;
  const warnings = [...verified.inspection.warnings];
  if (cleared > 0) warnings.push(`${plural(cleared, 'lien vers un modèle de document a été vidé', 'liens vers un modèle de document ont été vidés')}.`);
  return {
    projectId: P,
    name: header.project.name,
    bodySha256: read.bodySha256,
    counts: header.counts,
    events: header.history.events,
    head: header.history.head,
    origin: header.origin,
    createdBy: header.createdBy,
    authors: verified.inspection.authors,
    methodAdded,
    clearedTemplateLinks: cleared,
    files,
    notCarried: body.notCarried,
    warnings,
    relayId: offer?.kind === 'give' ? relayId : lineId,
    kind: offer?.kind === 'give' ? kind : 'transfer',
    until: offer?.kind === 'give' && kind === 'lend' ? offer.until : null,
    fromName: displayText(from.name),
    withoutConsent,
    mode: 'updated',
    update: { counts, absence },
  };
}


