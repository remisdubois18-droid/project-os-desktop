/**
 * Personnes reconnues par ce poste (F1B) : table `project_signers`, propre au poste. Une ligne = une personne que l'on a reconnue
 * en cliquant « C'est bien cette personne » devant son nom et l'identifiant court de son ordinateur (D-88 : aucun code à recopier).
 * La clé de ce poste n'a **jamais** de ligne (elle est dans le coffre). Rien ici n'écrit hors de la table et de l'événement du poste.
 */
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';
import { SIGNER_LABEL_MAX } from '../../../core/contracts/project-signature';
import { displayText } from '../../../core/domain/project-file';
import { shortFingerprint, type RecognizedSigner } from '../../../core/domain/project-signature';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';
import { refusal } from './service';

export interface SignerRow {
  id: string;
  fingerprint: string;
  publicKey: string;
  label: string;
  recognizedAt: string;
  retiredAt: string | null;
}

interface Stored {
  id: string;
  fingerprint: string;
  public_key: string;
  label: string;
  recognized_at: string;
  retired_at: string | null;
}

const FINGERPRINT = /^[0-9a-f]{64}$/;
const TECHNICAL = /[0-9a-f]{8}-[0-9a-f]{4}-|[0-9a-f]{24,}/i;

export const RECOGNIZED_SUMMARY = 'Une personne a été reconnue sur ce poste';
export const RETIRED_SUMMARY = 'Une personne n’est plus reconnue sur ce poste';

const toRow = (r: Stored): SignerRow => ({ id: r.id, fingerprint: r.fingerprint, publicKey: r.public_key, label: r.label, recognizedAt: r.recognized_at, retiredAt: r.retired_at });

export function listSigners(session: WorkspaceSession): SignerRow[] {
  return session.db.all<Stored>('SELECT id, fingerprint, public_key, label, recognized_at, retired_at FROM project_signers ORDER BY recognized_at, id').map(toRow);
}

/** Les personnes reconnues, sous la forme que `signerState` attend (lecture seule). */
export function recognizedSigners(session: WorkspaceSession): RecognizedSigner[] {
  return session.db.all<{ fingerprint: string; retired_at: string | null }>('SELECT fingerprint, retired_at FROM project_signers').map((r) => ({ fingerprint: r.fingerprint, retired: r.retired_at !== null }));
}

/**
 * Nom confirmé : 1 à 80 caractères, propre (aucun caractère de contrôle ni de direction d'écriture, aucune moitié de paire), qui
 * ne ressemble pas à un code technique. Les blancs répétés sont regroupés ; rien n'est coupé en silence.
 */
export function judgeSignerLabel(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const value = input.replace(/\s+/g, ' ').trim();
  const length = [...value].length;
  if (length < 1 || length > SIGNER_LABEL_MAX) return null;
  if (displayText(value) !== value || TECHNICAL.test(value)) return null;
  return value;
}

export const nameInvalid = (): PosError => refusal('VALIDATION', 'name_invalid', PROJECT_FILE_PHRASES.name_invalid);

export interface RecognizeInput {
  session: WorkspaceSession;
  fingerprint: string;
  publicKey: string;
  label: string;
}

/** Reconnaît une personne : une ligne et un événement propre au poste. Déjà reconnue : rien n'est écrit. Retirée : reconnue de nouveau (geste explicite). */
export function recognizeSigner(input: RecognizeInput): { row: SignerRow; written: boolean } {
  const { session } = input;
  if (!FINGERPRINT.test(input.fingerprint)) throw refusal('VALIDATION', 'signature_invalid', PROJECT_FILE_PHRASES.signature_invalid);
  const existing = session.db.get<Stored>('SELECT id, fingerprint, public_key, label, recognized_at, retired_at FROM project_signers WHERE fingerprint = ?', input.fingerprint);
  if (existing && existing.retired_at === null) return { row: toRow(existing), written: false };
  const now = session.now();
  let id = existing?.id ?? '';
  session.tx(() => {
    if (existing) {
      session.db.run('UPDATE project_signers SET retired_at = NULL, retired_reason = NULL, label = ?, recognized_at = ? WHERE id = ?', input.label, now, existing.id);
    } else {
      id = newId();
      session.db.run('INSERT INTO project_signers (id, fingerprint, public_key, label, recognized_at) VALUES (?, ?, ?, ?, ?)', id, input.fingerprint, input.publicKey, input.label, now);
    }
    session.record({
      projectId: null,
      entityKind: 'project_signer_out',
      entityId: id,
      action: 'signer_recognized',
      data: { summary: RECOGNIZED_SUMMARY },
      changes: [
        { field: 'name', before: existing?.label ?? null, after: input.label },
        { field: 'computer', before: null, after: shortFingerprint(input.fingerprint) },
      ],
    });
  });
  return { row: toRow(session.db.get<Stored>('SELECT id, fingerprint, public_key, label, recognized_at, retired_at FROM project_signers WHERE id = ?', id)!), written: true };
}

/** « Ne plus reconnaître » : marque la ligne ; ses fichiers sont ensuite refusés quelle que soit leur date. Déjà retirée : rien n'est écrit. */
export function retireSigner(session: WorkspaceSession, fingerprint: string): { row: SignerRow; written: boolean } {
  if (typeof fingerprint !== 'string' || !FINGERPRINT.test(fingerprint)) throw refusal('NOT_FOUND', null, 'Cette personne n’est pas dans la liste des personnes reconnues de ce poste. Rien n’a été modifié.');
  const existing = session.db.get<Stored>('SELECT id, fingerprint, public_key, label, recognized_at, retired_at FROM project_signers WHERE fingerprint = ?', fingerprint);
  if (!existing) throw refusal('NOT_FOUND', null, 'Cette personne n’est pas dans la liste des personnes reconnues de ce poste. Rien n’a été modifié.');
  if (existing.retired_at !== null) return { row: toRow(existing), written: false };
  const now = session.now();
  session.tx(() => {
    session.db.run('UPDATE project_signers SET retired_at = ? WHERE id = ?', now, existing.id);
    session.record({
      projectId: null,
      entityKind: 'project_signer_out',
      entityId: existing.id,
      action: 'signer_retired',
      data: { summary: RETIRED_SUMMARY },
      changes: [{ field: 'name', before: existing.label, after: null }, { field: 'computer', before: shortFingerprint(existing.fingerprint), after: null }],
    });
  });
  return { row: toRow({ ...existing, retired_at: now }), written: true };
}

/* ------------------------------------------------------------------ Gestes (appelés par les gestionnaires) -------- */

import type { Actor } from '../../../core/contracts/entities';
import type { ProjectSignerRecognized, ProjectSignerSelf, ProjectSignerView } from '../../../core/contracts/api/projectfile';
import { vaultLockedError, type SecretStore } from '../../app/secrets';
import { readProjectFileHeader, fileError } from './read';
import { ensureOwnSigner, readOwnSigner, verifyHeaderSignature } from './signature';
import { isTeamSpace } from './service';

const teamRefusal = (): PosError => refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);

export const signerView = (r: SignerRow): ProjectSignerView => ({ id: r.id, fingerprint: r.fingerprint, short: shortFingerprint(r.fingerprint), label: r.label, recognizedAt: r.recognizedAt, retiredAt: r.retiredAt });

function selfView(state: ReturnType<typeof readOwnSigner>, profile: Actor): ProjectSignerSelf {
  if (state.state !== 'ready') return { state: state.state, fingerprint: null, short: null, name: displayText(profile.name) };
  return { state: 'ready', fingerprint: state.signer.fingerprint, short: shortFingerprint(state.signer.fingerprint), name: displayText(profile.name) };
}

/** `projectfile.signer` : lecture pure. Ne crée jamais de clé et ne déclenche jamais de déverrouillage. */
export function readSelf(session: WorkspaceSession, secrets: SecretStore, profile: Actor): ProjectSignerSelf {
  if (isTeamSpace(session)) throw teamRefusal();
  return selfView(readOwnSigner(secrets), profile);
}

/** `projectfile.createSigner` : le geste qui crée le sceau, une seule fois. */
export function createSelf(session: WorkspaceSession, secrets: SecretStore, profile: Actor): ProjectSignerSelf {
  if (isTeamSpace(session)) throw teamRefusal();
  ensureOwnSigner(secrets, () => session.now());
  return selfView(readOwnSigner(secrets), profile);
}

export function listForApi(session: WorkspaceSession): ProjectSignerView[] {
  if (isTeamSpace(session)) throw teamRefusal();
  return listSigners(session).map(signerView);
}

/**
 * `projectfile.recognize` : relit l'**en-tête seul** du fichier (jamais son corps), vérifie la signature, reconnaît le signataire
 * sous le nom confirmé. Un fichier sans signature ou à signature fausse ne reconnaît personne. Un fichier de ce poste est déjà reconnu.
 */
export async function recognizeFromFile(session: WorkspaceSession, secrets: SecretStore, path: string, name: unknown): Promise<ProjectSignerRecognized> {
  if (isTeamSpace(session)) throw teamRefusal();
  const label = judgeSignerLabel(name);
  if (label === null) throw nameInvalid();
  const read = await readProjectFileHeader(path);
  const evidence = verifyHeaderSignature(read.header);
  if (evidence.kind === 'absent') throw fileError('unsigned');
  if (evidence.kind === 'invalid' || read.header.formatVersion < 2) throw fileError('signature_invalid');
  const own = readOwnSigner(secrets);
  // Coffre verrouillé : le sceau de ce poste est inconnu, ce fichier pourrait être le sien (jamais de ligne pour sa clé) : invite de déverrouillage.
  if (own.state === 'locked') throw vaultLockedError();
  if (own.state === 'ready' && own.signer.fingerprint === evidence.fingerprint) {
    const row: SignerRow = { id: '', fingerprint: evidence.fingerprint, publicKey: own.signer.publicKeyDer.toString('base64'), label, recognizedAt: session.now(), retiredAt: null };
    return { signer: signerView(row), alreadyRecognized: true, mine: true };
  }
  const publicKey = (read.header.signature as { publicKey: string }).publicKey;
  const done = recognizeSigner({ session, fingerprint: evidence.fingerprint, publicKey, label });
  return { signer: signerView(done.row), alreadyRecognized: !done.written, mine: false };
}

/** `projectfile.retire` : « Ne plus reconnaître ». Le sceau de ce poste n'a pas de ligne : le retirer est refusé clairement. */
export function retireForApi(session: WorkspaceSession, secrets: SecretStore, fingerprint: string): { signer: ProjectSignerView; alreadyRetired: boolean } {
  if (isTeamSpace(session)) throw teamRefusal();
  const own = readOwnSigner(secrets);
  if (own.state === 'ready' && own.signer.fingerprint === fingerprint) throw refusal('VALIDATION', 'own_signer', PROJECT_FILE_PHRASES.own_signer);
  const done = retireSigner(session, fingerprint);
  return { signer: signerView(done.row), alreadyRetired: !done.written };
}
