/**
 * Remise à jour automatique des anciens fichiers de ce poste (F1B, D-88 (2)). Un fichier du dossier partagé fait **avant** la
 * signature (version 1, sans signature) est refait en version 2 et signé — **seulement** si ce poste peut prouver qu'il l'a lui-même
 * fabriqué : même profil, même espace d'origine, aucune offre de relais, et un enregistrement de dépôt de ce poste qui porte le même
 * projet et le même code de contrôle du corps (le corps est relu entier et recoupé). L'ancien fichier **d'une autre personne** n'est
 * jamais signé ici : il reste refusé jusqu'à ce que son auteur l'ait remis à jour sur son poste.
 *
 * Ce que le poste signe ainsi, c'est le corps qu'il a lui-même déposé ; l'en-tête est refait à partir de ce corps. Seuls les champs
 * d'affichage de l'ancien en-tête (date, auteur, nom de l'espace, version du logiciel) sont repris tels quels : le projet, la tête
 * d'historique, les comptes et le schéma viennent du corps recoupé. Aucun sceau n'est créé s'il n'y a rien à refaire ; coffre
 * verrouillé ou inutilisable : rien n'est fait, sans invite.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import type { ProjectFileRefreshed } from '../../../core/contracts/api/projectfile';
import type { Actor } from '../../../core/contracts/entities';
import { PROJECT_FILE_FORMAT, PROJECT_FILE_FORMAT_VERSION, PROJECT_FILE_LIMITS, type ProjectFileHeader } from '../../../core/contracts/project-file';
import { parseProjectFileBody } from '../../../core/domain/project-file';
import type { SecretStore } from '../../app/secrets';
import { sharedFolders } from '../../shared/folders';
import { locationOf } from '../../shared/location';
import { documentsFolderOf } from '../../workspace/integrity';
import { withPassage } from '../../workspace/passage';
import type { WorkspaceSession } from '../../workspace/session';
import { readFromShare } from './from-share';
import { listProjectFiles } from './list';
import { readProjectFile, readProjectFileHeader } from './read';
import { ensureOwnSigner, readOwnSigner, signHeader } from './signature';
import { DEPOSIT_MODE } from './shared';

const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');
const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Ce poste a-t-il déposé ce projet avec ce corps ? (enregistrement propre au poste, écrit par le dépôt.) */
function depositedHere(session: WorkspaceSession, projectId: string, bodySha256: string): boolean {
  const rows = session.db.all<{ data: string | null }>("SELECT data FROM events WHERE entity_kind = 'project_file_out' AND action = 'deposited' AND entity_id = ?", projectId);
  return rows.some((r) => {
    try {
      return (JSON.parse(r.data ?? 'null') as { bodySha256?: unknown } | null)?.bodySha256 === bodySha256;
    } catch {
      return false;
    }
  });
}

type Refresh = 'refreshed' | 'left' | 'skipped';

const refreshOne = (session: WorkspaceSession, secrets: SecretStore, profile: Actor, target: string): Promise<Refresh> =>
  readFromShare(session, target, (path, brought) => refreshBrought(session, secrets, profile, path, { target, stamp: brought?.stamp ?? null }));

/** `path` : le fichier tel qu'il a été apporté ; `to` : sa place dans le dossier partagé, remplacée seulement s'il n'y a pas changé. */
async function refreshBrought(session: WorkspaceSession, secrets: SecretStore, profile: Actor, path: string, to: { target: string; stamp: string | null }): Promise<Refresh> {
  const folder = documentsFolderOf(session.db);
  if (folder === null || to.stamp === null) return 'skipped';
  const { target, stamp } = to;
  const head = await readProjectFileHeader(path);
  const h = head.header;
  // Seul un ancien fichier ordinaire (version 1, sans signature, sans offre) de ce profil et de cet espace est candidat.
  if (h.formatVersion !== 1 || h.signature !== undefined || h.relay !== undefined) return 'skipped';
  if (h.createdBy.id !== profile.id || h.origin.workspaceId !== session.info.id) return 'skipped';
  if (!depositedHere(session, h.project.id, h.body.sha256)) return 'skipped';
  const state = readOwnSigner(secrets);
  if (state.state === 'locked' || state.state === 'unavailable') return 'left';

  // Le corps est relu entier et recoupé avec l'en-tête : le projet, l'historique, les comptes et le schéma viennent du corps.
  const read = await readProjectFile(path, () => ({ state: 'mine', fingerprint: null, label: null }));
  const body = parseProjectFileBody(read.bodyValue);
  if (!body.ok) return 'skipped';
  const meta = body.body.meta;
  if (!sameJson(h.project, meta.project) || !sameJson(h.schema.migrations, meta.migrations) || !sameJson(h.history, meta.history) || !sameJson(h.counts, meta.counts)) return 'skipped';

  const raw = readFileSync(path);
  const eol = raw.indexOf(10);
  const bodyBytes = raw.subarray(eol + 1);
  if (eol < 0 || bodyBytes.length !== h.body.bytes || sha(bodyBytes) !== h.body.sha256) return 'left';

  let signer;
  try {
    signer = ensureOwnSigner(secrets, () => session.now());
  } catch {
    return 'left'; // coffre verrouillé ou inutilisable : rien n'est fait, aucune invite
  }
  const next: ProjectFileHeader = {
    format: PROJECT_FILE_FORMAT,
    formatVersion: PROJECT_FILE_FORMAT_VERSION,
    createdAt: h.createdAt,
    createdBy: h.createdBy,
    appVersion: h.appVersion,
    origin: h.origin,
    project: meta.project,
    schema: { migrations: meta.migrations },
    history: meta.history,
    counts: meta.counts,
    body: h.body,
  };
  next.signature = signHeader(next, signer);
  const headerBytes = Buffer.from(JSON.stringify(next), 'utf8');
  if (headerBytes.length > PROJECT_FILE_LIMITS.headerBytes) return 'left';
  const done = await withPassage(session.info.directory, async (source) => {
    writeFileSync(source, Buffer.concat([headerBytes, Buffer.from('\n'), bodyBytes]), { mode: 0o600 });
    return sharedFolders.ask(locationOf(folder), folder, 'putBack', { source, target, stamp, mode: DEPOSIT_MODE });
  });
  return done === 'replaced' ? 'refreshed' : 'left';
}

export async function refreshOwnFiles(session: WorkspaceSession, secrets: SecretStore, profile: Actor): Promise<ProjectFileRefreshed> {
  const listed = await listProjectFiles(session, { profile, secrets });
  let refreshed = 0;
  let left = 0;
  if (listed.folder.state !== 'ready') return { refreshed, left };
  for (const e of listed.entries) {
    if (e.status !== 'ok' || e.signature?.state !== 'unsigned' || e.summary?.createdBy.id !== profile.id) continue;
    let result: Awaited<ReturnType<typeof refreshOne>>;
    try {
      result = await refreshOne(session, secrets, profile, e.path);
    } catch {
      result = 'left';
    }
    if (result === 'refreshed') refreshed++;
    else if (result === 'left') left++;
  }
  return { refreshed, left };
}
