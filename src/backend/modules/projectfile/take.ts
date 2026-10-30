/**
 * Reprendre un fichier du projet (F3, UC-42 partiel) : un seul geste. Pour un projet **absent**, la logique d'`apply` crée le
 * projet dans une transaction, et un crochet interne y inscrit, tout ou rien, la ligne de relais `holds` et, pour une reprise
 * sans l'accord de l'ancien, l'événement de reprise (qui voyage avec le projet). La mise à jour d'un projet déjà présent est
 * `update.ts` (étape 6). Le motif est obligatoire sauf pour un don adressé à ce poste et le retour d'un relais de ce poste.
 */
import type { ProjectFileTaken } from '../../../core/contracts/api/projectfile';
import type { Actor } from '../../../core/contracts/entities';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';
import type { RelayKind } from '../../../core/contracts/project-relay';
import { newId } from '../../../core/domain/ids';
import { displayText } from '../../../core/domain/project-file';
import { judgeMotive } from '../../../core/domain/project-relay';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule } from '../types';
import { applyProjectFile, type ApplyInternals } from './apply';
import { fileError, type ReadFile } from './read';
import { RELAY_TABLE, alreadyTaken, relayInspection } from './relay';
import { isTeamSpace, refusal } from './service';

export interface TakeInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  profile: Actor;
  path: string;
  read: ReadFile;
  expected: { bodySha256: string; offerId: string | null; motiveRequired: boolean };
  motive?: string | undefined;
}

const TAKEN_OVER_SUMMARY = 'Projet repris sans l’accord de la personne qui le tenait';

export async function takeProject(input: TakeInput, internals: ApplyInternals = {}): Promise<ProjectFileTaken> {
  const { session, read, profile } = input;
  if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
  // Le fichier remplacé entre l'aperçu et la reprise est refusé (code de contrôle) ; l'en-tête, lui, n'est pas couvert par ce code.
  if (input.expected.bodySha256 !== read.bodySha256) throw fileError('altered');
  const header = read.header;
  const P = header.project.id;
  const seen = relayInspection(session, header, profile);
  const offer = seen.offerRaw;
  if ((offer?.relayId ?? null) !== input.expected.offerId || seen.motiveRequired !== input.expected.motiveRequired) throw fileError('offer_changed');
  const present = session.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', P);
  if (present?.deleted_at) throw refusal('VALIDATION', 'in_trash', PROJECT_FILE_PHRASES.in_trash);
  // « Déjà repris par vous » est plus utile que « déjà présent » : un don repris n'est jamais rejoué.
  if (seen.alreadyTaken || (offer !== null && alreadyTaken(session, offer.relayId))) throw refusal('VALIDATION', 'already_taken', PROJECT_FILE_PHRASES.already_taken);
  // La mise à jour d'un projet présent vient avec `update.ts` ; d'ici là, un projet présent n'est jamais remplacé.
  if (present) throw refusal('VALIDATION', 'already_present', PROJECT_FILE_PHRASES.already_present);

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

  const applied = await applyProjectFile(
    {
      session,
      modules: input.modules,
      profile,
      path: input.path,
      read,
      expectedSha256: input.expected.bodySha256,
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
  };
}

