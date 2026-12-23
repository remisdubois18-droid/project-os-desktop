/**
 * Clés des dossiers de projet : la base est la référence, le fichier du dossier n'en est qu'un exemplaire.
 *
 * Un fichier de clé absent est réécrit ; un fichier que l'application a posé elle-même est mis à jour ; tout autre est laissé tel quel, dit
 * (`refusal`), et jamais suivi. Tout ce qui touche au dossier passe par `store.ts` : un dossier absent fait attendre la clé, jamais la
 * personne. Ce qui reste à poser se lit dans la base seule (`pending`).
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { PROJECT_KEY_MAX_BYTES, PROJECT_KEY_MAX_FORMER, PROJECT_KEY_MAX_PREVIOUS, PROJECT_KEY_REFUSALS, projectKeyFileName, setAsideKeyName, type FolderProof, type PendingProjectKey, type ProjectKeyRefusal } from '../../../core/contracts/project-copy';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_FOLDER_CAUSES, type ProjectFolderCause } from '../../../core/contracts/project-folder';
import { PROJECTS_KEY_META } from '../../workspace/project-keys';
import { recoveryReference } from '../../workspace/recovery-file';
import { readRecoveryKey, type RecoveryRecipient, type RecoverySecret } from '../../workspace/recovery-key';
import type { WorkspaceSession } from '../../workspace/session';
import { awayFromQueue, inBackground } from '../../shared/call-place';
import type { FolderAccess, FolderRow } from '../projectfolder/access';
import { base64Of, copyError, KEY_BYTES, sha256Hex } from './crypto';
import { drawProjectKey, keyFileWithPassword, onlyLacksEnvelopes, openWithKnown, openWithPassword, openWithRecovery, openWithWorkspace, parseKeyFile, renewProjectKey, serializeKeyFile, takeOverKeyFile, withRecoverySheet, type ProjectIdentity, type ProjectKeyFile, type ProjectKeyring, type ProjectsKey } from './key-file';
import { ProjectStore, type AppDir } from './store';

interface KeyRow {
  folder_id: string;
  project_id: string;
  key_file: string;
  known_sha256: string;
  placed_sha256: string | null;
  refusal: ProjectKeyRefusal | null;
}

/** Où en est le fichier de clé d'un dossier, après un essai de le poser. */
export type KeyPlacement =
  | { state: 'placed' }
  /** Le dossier ne peut pas être écrit pour l'instant. */
  | { state: 'waiting'; cause: ProjectFolderCause }
  /** Un autre fichier de clé occupe la place : laissé tel quel. */
  | { state: 'refused'; refusal: ProjectKeyRefusal; /** L'Espace de travail a déjà changé la clé que cette base tient encore. */ changed?: true }
  /** Ce projet n'a pas de dossier à lui : rien à poser. */
  | { state: 'none' };

/** Trousseaux des anciens fichiers de clé d'un dossier que l'on sait ouvrir, nombre de ceux qui restent fermés ; `more` : d'autres n'ont pas été lus. */
export type FormerKeys = { state: 'read'; rings: ProjectKeyring[]; closed: number; more: boolean } | { state: 'waiting'; cause: ProjectFolderCause };

/** Contenus voulus dont l'empreinte est gardée : un par geste sur la clé de secours ou le mot de passe du projet. */
const KNOWN_MAX = 500;

const ProjectsKeySchema = z.strictObject({ keyId: z.string().max(64), key: base64Of(KEY_BYTES), createdAt: z.string().max(64) });

const identityOf = (row: { folder_id: string; project_id: string }): ProjectIdentity => ({ folderId: row.folder_id, projectId: row.project_id });

/** Ouvre un fichier de clé par la clé des projets, sinon par la feuille de secours. Un sceau faux vaut un fichier fermé. */
function openQuietly(file: ProjectKeyFile, projects: ProjectsKey | null, sheet: RecoverySecret | undefined): ProjectKeyring | null {
  try {
    return (projects && openWithWorkspace(file, projects)) ?? (sheet ? openWithRecovery(file, sheet) : null);
  } catch {
    return null;
  }
}

const UNCHANGED = 'Rien n’a changé.';

const PROOF_REFUSALS = {
  needed: 'Il faut le mot de passe de ce projet, ou la feuille de secours de l’Espace de travail qui le tenait.',
  password: 'Ce mot de passe n’ouvre pas ce projet. Vérifiez les majuscules et la langue du clavier.',
  recovery: 'Cette feuille de secours n’ouvre pas ce projet. Prenez celle de l’Espace de travail qui le tenait en dernier.',
} as const;
const refuseProof = (why: keyof typeof PROOF_REFUSALS): never => {
  throw new PosError('VALIDATION', PROOF_REFUSALS[why], { reason: 'proof', proof: why });
};

export class ProjectKeys {
  /** Un seul fichier de clé posé à la fois : l'ouverture et un geste sur la clé de secours peuvent se croiser. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly access: FolderAccess,
    private readonly files: ProjectStore = new ProjectStore(access),
  ) {}

  /* ------------------------------------------------------------------ Base */

  private projectsKey(): ProjectsKey | null {
    const row = this.s.db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', PROJECTS_KEY_META);
    if (!row) return null;
    const { keyId, key } = ProjectsKeySchema.parse(JSON.parse(row.value));
    return { keyId, key: Buffer.from(key, 'base64') };
  }

  /** La clé des projets, tirée au premier besoin. À appeler dans une transaction. */
  private ensureProjectsKey(): ProjectsKey {
    const known = this.projectsKey();
    if (known) return known;
    const drawn = { keyId: randomUUID(), key: randomBytes(KEY_BYTES) };
    this.s.db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?)', PROJECTS_KEY_META, JSON.stringify({ keyId: drawn.keyId, key: drawn.key.toString('base64'), createdAt: this.s.now() }));
    return drawn;
  }

  private row(folderId: string): KeyRow | null {
    return this.s.db.get<KeyRow>('SELECT folder_id, project_id, key_file, known_sha256, placed_sha256, refusal FROM project_copy_keys WHERE folder_id = ? AND key_file IS NOT NULL', folderId) ?? null;
  }

  private rows(): KeyRow[] {
    return this.s.db.all<KeyRow>('SELECT folder_id, project_id, key_file, known_sha256, placed_sha256, refusal FROM project_copy_keys WHERE key_file IS NOT NULL ORDER BY folder_id');
  }

  /** Note le contenu voulu du fichier de clé. `found` : contenu trouvé dans le dossier, que la personne vient de reprendre. */
  private store(file: ProjectKeyFile, found?: Uint8Array): void {
    const text = serializeKeyFile(file);
    const row = this.row(file.folderId);
    const known = JSON.parse(row?.known_sha256 ?? '[]') as string[];
    // Clé changée : la dernière copie est fermée avec celle d'avant, une autre est à faire, même après un arrêt.
    if (row && this.opened(row).file.keyId !== file.keyId) this.s.db.run('UPDATE project_copy_folders SET head_event = NULL WHERE folder_id = ?', file.folderId);
    const all = [...known, ...(found ? [sha256Hex(found)] : []), sha256Hex(text)].slice(-KNOWN_MAX);
    this.s.db.run(
      `INSERT INTO project_copy_keys (folder_id, project_id, key_file, known_sha256) VALUES (?, ?, ?, ?)
       ON CONFLICT (folder_id) DO UPDATE SET key_file = excluded.key_file, known_sha256 = excluded.known_sha256, refusal = NULL`,
      file.folderId,
      file.projectId,
      text,
      JSON.stringify(all),
    );
  }

  /** Clé demandée mais pas tirée : le projet reste nommé par `pending`, avec la raison s'il y en a une. */
  private asked(folder: FolderRow, refusal: ProjectKeyRefusal | null): void {
    this.s.db.run(
      `INSERT INTO project_copy_keys (folder_id, project_id, key_file, known_sha256, refusal) VALUES (?, ?, NULL, '[]', ?)
       ON CONFLICT (folder_id) DO UPDATE SET refusal = excluded.refusal WHERE key_file IS NULL AND refusal IS NOT excluded.refusal`,
      folder.folder_id,
      folder.project_id,
      refusal,
    );
  }

  /** Fichier voulu et trousseau d'une ligne de la base. Une ligne que la clé des projets n'ouvre pas est une base abîmée. */
  private opened(row: KeyRow): { file: ProjectKeyFile; ring: ProjectKeyring } {
    const reading = parseKeyFile(row.key_file, identityOf(row));
    const projects = this.projectsKey();
    const ring = reading.kind === 'ok' && projects ? openWithWorkspace(reading.file, projects) : null;
    if (reading.kind !== 'ok' || !ring) throw copyError('keyDamaged');
    return { file: reading.file, ring };
  }

  /** Trousseau du projet, d'après la base ; `null` : il n'a pas de dossier à lui, ou pas encore de clé. */
  ring(projectId: string): ProjectKeyring | null {
    const folder = this.access.row(projectId);
    const row = folder && this.row(folder.folder_id);
    return row && this.opened(row).ring;
  }

  /* ------------------------------------------------------------------ Dossier montré, pas encore à ce projet ici */

  /** Trousseau de la base pour ce dossier, qu'elle le tienne encore ou l'ait tenu. */
  private knownRing(folderId: string): ProjectKeyring | null {
    const row = this.row(folderId);
    return row && this.opened(row).ring;
  }

  /**
   * Trousseau sans rien demander à la personne : la clé des projets, ou une clé que cette base tenait déjà pour ce dossier. Elle avait changé
   * cette clé, et un ancien fichier a été remis : le trousseau est celui de la base, pour ne rien refermer avec l'ancienne.
   */
  opensAlone(file: ProjectKeyFile): ProjectKeyring | null {
    const projects = this.projectsKey();
    const known = this.knownRing(file.folderId);
    const mine = (projects && openWithWorkspace(file, projects)) ?? (known && openWithKnown(file, known));
    if (!mine || !known) return mine;
    return known.has(file.keyId) ? known.reading(mine) : mine.reading(known);
  }

  /** Trousseau par la preuve donnée : mot de passe du projet, ou mots de la feuille de secours. Rien n'en est gardé. */
  async unlock(file: ProjectKeyFile, { password, passphrase }: FolderProof): Promise<ProjectKeyring> {
    const alone = this.opensAlone(file);
    if (alone) return alone;
    const known = this.knownRing(file.folderId);
    const proved = (ring: ProjectKeyring | null, why: 'password' | 'recovery') => (ring === null ? refuseProof(why) : known ? ring.reading(known) : ring);
    if (password !== undefined) return proved(await openWithPassword(file, password), 'password');
    if (passphrase !== undefined) return proved(openWithRecovery(file, readRecoveryKey(passphrase)), 'recovery');
    return refuseProof('needed');
  }

  /**
   * Dossier repris par cet Espace de travail, dans la transaction de l'appelant : même clé, enveloppes refaites pour lui. Il avait déjà changé
   * cette clé : la sienne l'emporte, et le fichier trouvé (`bytes`) sera remplacé.
   */
  inherit(file: ProjectKeyFile, ring: ProjectKeyring, bytes: Uint8Array): void {
    const row = this.row(file.folderId);
    const known = row && this.opened(row);
    const newer = known !== null && known.ring.keyId !== file.keyId && known.ring.has(file.keyId);
    this.store(newer ? known.file : takeOverKeyFile(file, ring, known?.ring ?? null, { projects: this.ensureProjectsKey(), sheet: recoveryReference(this.s.db) }, PROJECT_KEY_MAX_PREVIOUS), bytes);
  }

  /* ------------------------------------------------------------------ Dossier */

  /** Après une attente : le projet n'a été ni effacé, ni ramené, ni rattaché à un autre dossier. */
  private stillThere(folder: FolderRow): boolean {
    return this.access.row(folder.project_id)?.folder_id === folder.folder_id;
  }

  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    const before = this.queue;
    // Attendre hors de la file : celui qui pose sa clé peut avoir besoin d'y revenir.
    const run = awayFromQueue(() => before).then(work);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Travail dans `.project-os/`, sur le fichier de clé de ce dossier. Une erreur du disque devient une attente. */
  private async inFolder(folder: FolderRow, work: (dir: AppDir, name: string) => Promise<KeyPlacement>): Promise<KeyPlacement> {
    const answer = await this.files.enter(folder, true, (dir) => work(dir, projectKeyFileName(folder.folder_id)));
    return 'value' in answer ? answer.value : { state: 'waiting', cause: answer.waiting };
  }

  /**
   * Que faire du fichier trouvé ? `wanted` : c'est celui que la base veut. `ours` : l'application l'avait posé, il peut être remplacé. Une
   * clé que la base a déjà remplacée est dans le même cas, même posée par un autre état de la base, comme le fichier voulu à qui il ne
   * manque qu'une enveloppe, ou que son début : une pose a été coupée là où le dossier n'accepte pas de lien physique.
   */
  private judge(found: Buffer | 'unfit', identity: ProjectIdentity, row: KeyRow | null): 'wanted' | 'ours' | ProjectKeyRefusal {
    if (found === 'unfit') return 'damaged';
    const sha = sha256Hex(found);
    if (row && sha === sha256Hex(row.key_file)) return 'wanted';
    if (row && Buffer.from(row.key_file).subarray(0, found.length).equals(found)) return 'ours';
    if (row && (JSON.parse(row.known_sha256) as string[]).includes(sha)) return 'ours';
    const reading = parseKeyFile(found, identity);
    if (reading.kind !== 'ok') return reading.kind === 'otherFolder' ? 'foreign' : reading.kind;
    const wanted = row && parseKeyFile(row.key_file, identity);
    if (wanted?.kind === 'ok' && onlyLacksEnvelopes(reading.file, wanted.file)) return 'ours';
    const projects = this.projectsKey();
    try {
      if (!projects || !openWithWorkspace(reading.file, projects)) return 'foreign';
    } catch {
      return 'foreign';
    }
    const known = row && this.opened(row).ring;
    return known && known.keyId !== reading.file.keyId && known.has(reading.file.keyId) ? 'ours' : 'ahead';
  }

  private keyIdIn(found: Buffer | 'unfit' | null, identity: ProjectIdentity): string | null {
    const reading = found instanceof Buffer ? parseKeyFile(found, identity) : null;
    return reading?.kind === 'ok' ? reading.file.keyId : null;
  }

  /** Pose la clé voulue par la base. Sans effet si elle est déjà en place, relue à l'identique. */
  private async place(projectId: string): Promise<KeyPlacement> {
    const folder = this.access.row(projectId);
    let row = folder && this.row(folder.folder_id);
    if (!folder || !row) return { state: 'none' };
    const { folder_id: folderId } = folder;
    const placement = await this.inFolder(folder, async (dir, name) => {
      const found = await dir.small(name, PROJECT_KEY_MAX_BYTES);
      // Relue après l'attente du dossier : la feuille a pu changer, le projet être effacé ou ramené dans l'Espace de travail.
      row = this.stillThere(folder) ? this.row(folderId) : null;
      if (!row) return { state: 'none' };
      const judged = found === null ? 'ours' : this.judge(found, identityOf(row), row);
      if (judged === 'wanted') return { state: 'placed' };
      if (judged === 'ahead' && this.keyIdIn(found, identityOf(row)) !== this.opened(row).file.keyId) return { state: 'refused', refusal: judged, changed: true };
      if (judged !== 'ours') return { state: 'refused', refusal: judged };
      const placed = await dir.put(name, row.key_file, found instanceof Buffer ? found : null);
      // Un autre fichier vient de prendre la place : il sera jugé au prochain essai.
      return placed ? { state: 'placed' } : { state: 'waiting', cause: 'location' };
    });
    // Rien n'est écrit dans la base quand elle le sait déjà : ce contrôle passe à chaque dépôt.
    if (placement.state === 'placed' && row) {
      const sha = sha256Hex(row.key_file);
      if (row.refusal !== null || row.placed_sha256 !== sha) await this.access.write(() => this.s.db.run('UPDATE project_copy_keys SET placed_sha256 = ?, placed_at = ?, refusal = NULL WHERE folder_id = ?', sha, this.s.now(), folderId));
    } else if (placement.state === 'refused' && row?.refusal !== placement.refusal) {
      await this.access.write(() => this.s.db.run('UPDATE project_copy_keys SET refusal = ? WHERE folder_id = ?', placement.refusal, folderId));
    }
    return placement;
  }

  /**
   * Donne sa clé au dossier d'un projet et la pose. Une clé n'est tirée que si le dossier n'en a aucune : celle qu'il a déjà est la seule à
   * ouvrir ce qu'il contient. Dossier absent ou place déjà prise : la demande est notée, et reprise par `placePending`.
   */
  ensure(projectId: string): Promise<KeyPlacement> {
    return this.exclusive(() => this.drawnAndPlaced(projectId));
  }

  private async drawnAndPlaced(projectId: string): Promise<KeyPlacement> {
    const folder = this.access.row(projectId);
    if (!folder) return { state: 'none' };
    if (this.row(folder.folder_id)) return this.place(projectId);
    const looked = await this.inFolder(folder, async (dir, name) => {
      const found = await dir.small(name, PROJECT_KEY_MAX_BYTES);
      const judged = found === null ? null : this.judge(found, identityOf(folder), null);
      return judged === null || judged === 'wanted' || judged === 'ours' ? { state: 'none' } : { state: 'refused', refusal: judged };
    });
    if (looked.state !== 'none') {
      await this.access.write(() => {
        if (this.stillThere(folder)) this.asked(folder, looked.state === 'refused' ? looked.refusal : null);
      });
      return looked;
    }
    await this.access.write(() => {
      if (this.stillThere(folder) && !this.row(folder.folder_id)) this.store(drawProjectKey(identityOf(folder), this.ensureProjectsKey(), recoveryReference(this.s.db)));
    });
    return this.place(projectId);
  }

  /* ------------------------------------------------------------------ Mot de passe du projet */

  /** Mot de passe du projet choisi, changé ou retiré (`null`). La clé reste : qui avait l'ancien a pu la garder. */
  setPassword(projectId: string, password: string | null): Promise<KeyPlacement> {
    return this.remake(projectId, (file, ring) => keyFileWithPassword(file, ring, password));
  }

  /**
   * « Changer la clé du projet » : les copies à venir ne s'ouvrent plus avec ce que d'autres ont pu garder. La clé d'avant est enfermée dans la
   * nouvelle : les copies déjà là se lisent encore. Remettre le mot de passe d'avant rendrait l'accès à qui l'on écarte : refusé.
   */
  renew(projectId: string, password: string | null): Promise<KeyPlacement> {
    return this.remake(projectId, async (file, ring) => {
      if (password !== null && (await openWithPassword(file, password))) throw new PosError('VALIDATION', 'C’est le mot de passe d’avant : les personnes qui l’ont ouvriraient encore ce projet. Choisissez-en un autre.', { reason: 'samePassword' });
      return renewProjectKey(file, ring, { projects: this.ensureProjectsKey(), sheet: recoveryReference(this.s.db), password });
    });
  }

  /**
   * Refait le fichier de clé, le garde dans la base, puis le pose. Commence seulement si le dossier répond et porte le bon fichier : sinon la
   * personne croirait son geste fait. Le dossier perdu entre les deux garde le fichier d'avant, qui ouvre toujours ses copies ; le nouveau
   * attend dans la base (`waiting`), posé au prochain passage.
   */
  private remake(projectId: string, change: (file: ProjectKeyFile, ring: ProjectKeyring) => Promise<ProjectKeyFile>): Promise<KeyPlacement> {
    return this.exclusive(async () => {
      const now = await this.drawnAndPlaced(projectId);
      const folder = this.access.row(projectId);
      const row = folder && this.row(folder.folder_id);
      if (now.state === 'waiting') throw new PosError('CONFLICT', `${PROJECT_FOLDER_CAUSES[now.cause].message} ${UNCHANGED}`, { reason: 'waiting', cause: now.cause });
      if (now.state === 'refused') throw new PosError('CONFLICT', `${PROJECT_KEY_REFUSALS[now.refusal]} ${UNCHANGED}`, { reason: 'keyRefused' });
      if (!folder || !row) throw new PosError('NOT_FOUND', `Ce projet n’a pas de dossier à lui. ${UNCHANGED}`);
      const { file, ring } = this.opened(row);
      const made = await change(file, ring);
      await this.access.write(() => {
        // Pendant le calcul, la feuille de secours a pu changer, ou le projet quitter ce dossier.
        if (!this.stillThere(folder) || this.row(folder.folder_id)?.key_file !== row.key_file) throw new PosError('CONFLICT', `Ce projet vient de changer. Recommencez. ${UNCHANGED}`);
        this.store(made);
      });
      return this.place(projectId);
    });
  }

  /** Ce que l'écran dit du partage, d'après la base seule. `waiting` : le dossier n'a pas encore le dernier fichier de clé. */
  sharing(folderId: string): { password: boolean; waiting: boolean } {
    const row = this.row(folderId);
    const reading = row && parseKeyFile(row.key_file, identityOf(row));
    return { password: reading?.kind === 'ok' && reading.file.envelopes.password !== null, waiting: row !== null && row.placed_sha256 !== sha256Hex(row.key_file) };
  }

  /** Dernière pose du fichier de clé dans le dossier. */
  placedAt(folderId: string): string | null {
    return this.s.db.get<{ at: string | null }>('SELECT placed_at AS at FROM project_copy_keys WHERE folder_id = ?', folderId)?.at ?? null;
  }

  /* ------------------------------------------------------------------ Clé reprise ou remise */

  /**
   * La personne reprend le fichier de clé trouvé dans le dossier, plus récent que cette base (restaurée d'une sauvegarde plus ancienne), ou
   * que seule sa feuille de secours ouvre encore. Les clés que la base avait déjà sont gardées avec la clé reprise.
   */
  adopt(projectId: string, sheet?: RecoverySecret): Promise<KeyPlacement> {
    return this.exclusive(async () => {
      const folder = this.access.row(projectId);
      if (!folder) return { state: 'none' };
      let taken: { file: ProjectKeyFile; ring: ProjectKeyring; bytes: Buffer } | null = null;
      const looked = await this.inFolder(folder, async (dir, name) => {
        const bytes = await dir.small(name, PROJECT_KEY_MAX_BYTES);
        if (bytes === null) return { state: 'none' };
        const reading = bytes === 'unfit' ? null : parseKeyFile(bytes, identityOf(folder));
        if (bytes === 'unfit' || reading?.kind !== 'ok') return { state: 'refused', refusal: reading?.kind === 'tooNew' ? 'tooNew' : reading?.kind === 'otherFolder' ? 'foreign' : 'damaged' };
        const projects = this.projectsKey();
        const ring = (projects && openWithWorkspace(reading.file, projects)) ?? (sheet ? openWithRecovery(reading.file, sheet) : null);
        if (!ring) return { state: 'refused', refusal: 'foreign' };
        taken = { file: reading.file, ring, bytes };
        return { state: 'none' };
      });
      if (looked.state !== 'none' || !taken) return looked;
      const { file, ring, bytes } = taken as { file: ProjectKeyFile; ring: ProjectKeyring; bytes: Buffer };
      await this.access.write(() => {
        if (!this.stillThere(folder)) return;
        const row = this.row(folder.folder_id);
        const known = row && this.opened(row).ring;
        // Clé déjà remplacée ici : la reprendre rendrait l'accès à qui en a été écarté.
        if (known && known.keyId !== ring.keyId && known.has(ring.keyId)) throw copyError('keyRefused');
        this.store(takeOverKeyFile(file, ring, known, { projects: this.ensureProjectsKey(), sheet: recoveryReference(this.s.db) }), bytes);
      });
      return this.place(projectId);
    });
  }

  /** Pourquoi le fichier trouvé dans le dossier n'a pas été remplacé, d'après le dernier essai. */
  refusalOf(folderId: string): ProjectKeyRefusal | null {
    return this.s.db.get<{ refusal: ProjectKeyRefusal | null }>('SELECT refusal FROM project_copy_keys WHERE folder_id = ?', folderId)?.refusal ?? null;
  }

  /**
   * « Remettre le bon fichier » : celui qui occupe la place est mis de côté à l'identique, jamais détruit, puis la clé de la base est posée
   * (ou tirée, si le dossier n'en avait pas encore reçu). Un fichier d'une version plus récente de Project OS n'est pas touché.
   */
  async restore(projectId: string): Promise<KeyPlacement> {
    const cleared = await this.exclusive(async () => {
      const folder = this.access.row(projectId);
      if (!folder) return { state: 'none' } as const;
      const { folder_id: folderId } = folder;
      return this.inFolder(folder, async (dir, name) => {
        const found = await dir.small(name, PROJECT_KEY_MAX_BYTES);
        if (found === null) return { state: 'none' };
        const judged = this.judge(found, identityOf(folder), this.row(folderId));
        if (judged === 'wanted' || judged === 'ours') return { state: 'none' };
        if (judged === 'tooNew') return { state: 'refused', refusal: judged };
        await dir.moveAside(name, setAsideKeyName(folderId, randomUUID()));
        return { state: 'none' };
      });
    });
    return cleared.state === 'none' ? this.ensure(projectId) : cleared;
  }

  /** Retire du dossier `dir` le fichier de clé que cette base y a posé ; `false` : il n'est pas d'ici, il est laissé. */
  withdraw(dir: AppDir, identity: ProjectIdentity): Promise<boolean> {
    return this.exclusive(async () => {
      const name = projectKeyFileName(identity.folderId);
      const found = await dir.small(name, PROJECT_KEY_MAX_BYTES);
      if (found === null) return dir.confirm().then(() => true);
      const judged = this.judge(found, identity, this.row(identity.folderId));
      return found !== 'unfit' && (judged === 'wanted' || judged === 'ours') && dir.remove(name, sha256Hex(found));
    });
  }

  /**
   * Clés laissées dans le dossier par ses anciens rattachements. Une sauvegarde restaurée ne rend pas le dossier : le projet le reprend sous
   * un nouvel identifiant, avec une nouvelle clé. Les copies d'avant s'ouvrent encore avec la clé des projets, restée dans la base, ou avec la
   * feuille de secours. Rien n'est écrit, ni dans le dossier ni dans la base.
   */
  async former(projectId: string, sheet?: RecoverySecret): Promise<FormerKeys> {
    const folder = this.access.row(projectId);
    const rings: ProjectKeyring[] = [];
    let closed = 0;
    let more = false;
    if (!folder) return { state: 'read', rings, closed, more };
    const looked = await this.files.enter(folder, false, async (dir) => {
      // Ceux que la base connaît d'abord : des fichiers déposés par un autre ne les cachent pas.
      const ids = new Set(this.rows().flatMap((row) => (row.project_id === projectId ? [row.folder_id] : [])));
      const listed = await dir.keyFiles([...ids, folder.folder_id], PROJECT_KEY_MAX_FORMER);
      more = listed.more;
      for (const id of listed.ids) ids.add(id);
      ids.delete(folder.folder_id);
      const projects = this.projectsKey();
      for (const id of ids) {
        const bytes = await dir.small(projectKeyFileName(id), PROJECT_KEY_MAX_BYTES);
        if (bytes === null) continue;
        const reading = bytes instanceof Buffer ? parseKeyFile(bytes, { folderId: id, projectId }) : null;
        const ring = reading?.kind === 'ok' ? openQuietly(reading.file, projects, sheet) : null;
        if (ring) rings.push(ring);
        else closed += 1;
      }
    });
    return 'waiting' in looked ? { state: 'waiting', cause: looked.waiting } : { state: 'read', rings, closed, more };
  }

  /* ------------------------------------------------------------------ Clé de secours */

  /** L'enveloppe de secours voulue n'est pas celle de la feuille `sheet`. */
  private behind(row: KeyRow, sheet: RecoveryRecipient | null): boolean {
    const reading = parseKeyFile(row.key_file, identityOf(row));
    return reading.kind !== 'ok' || (reading.file.envelopes.recovery?.publicKey ?? null) !== (sheet?.publicKey ?? null);
  }

  /**
   * Referme la clé de chaque dossier pour la feuille `sheet`, dans la transaction en cours, puis la pose dès que la transaction est finie.
   * Une clé qui ne peut pas être refermée ne gêne ni les autres ni le geste : elle reste dans `pending`.
   */
  onSheet(sheet: RecoveryRecipient | null): void {
    const rows = this.rows().filter((row) => this.behind(row, sheet));
    for (const row of rows) {
      try {
        const { file, ring } = this.opened(row);
        this.store(withRecoverySheet(file, ring, sheet));
      } catch {
        /* dite par `pending` */
      }
    }
    if (rows.length > 0) inBackground(() => setImmediate(() => void this.placePending().catch(() => undefined)));
  }

  /** Dossiers dont la clé n'est pas encore celle que veut la base, ou qui n'ont pas pu en recevoir, nommés d'après la base seule. */
  pending(): PendingProjectKey[] {
    const sheet = recoveryReference(this.s.db);
    return this.s.db
      .all<Omit<KeyRow, 'key_file'> & { key_file: string | null; name: string }>('SELECT k.*, p.name FROM project_copy_keys k JOIN project_folders f ON f.folder_id = k.folder_id JOIN projects p ON p.id = k.project_id ORDER BY p.name, p.id')
      .filter(({ key_file, ...row }) => key_file === null || row.refusal !== null || row.placed_sha256 !== sha256Hex(key_file) || this.behind({ ...row, key_file }, sheet))
      .map((row) => ({ projectId: row.project_id, projectName: row.name, refusal: row.refusal }));
  }

  async placePending(): Promise<void> {
    if (this.s.isClosed) return;
    for (const { projectId } of this.pending()) {
      if (this.s.isClosed || this.s.lockLost) return;
      // Un dossier qui échoue n'empêche pas les suivants ; il reste dans `pending`.
      await this.ensure(projectId).catch(() => undefined);
    }
  }

  /** À l'ouverture : rattrape une clé de secours changée sans ce module, puis pose ce qui attendait. */
  async atOpen(): Promise<void> {
    const sheet = recoveryReference(this.s.db);
    if (this.rows().some((row) => this.behind(row, sheet))) await this.access.write(() => this.onSheet(sheet));
    await this.placePending();
  }

  /* ------------------------------------------------------------------ Signatures de cet Espace de travail */

  async signedWith(fingerprint: string): Promise<void> {
    if (this.ownSigners().has(fingerprint)) return;
    await this.access.write(() => this.s.db.run('INSERT OR IGNORE INTO project_copy_own_signatures (fingerprint, added_at) VALUES (?, ?)', fingerprint, this.s.now()));
  }

  ownSigners(): ReadonlySet<string> {
    return new Set(this.s.db.all<{ fingerprint: string }>('SELECT fingerprint FROM project_copy_own_signatures').map((r) => r.fingerprint));
  }
}
