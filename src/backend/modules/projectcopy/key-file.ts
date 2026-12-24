/**
 * Fichier de la clé d'un projet (`docs/formats/CLE_ET_COPIE_DU_PROJET.md`) : une clé tirée au hasard, enfermée dans des enveloppes. Chacune
 * suffit à l'ouvrir : l'Espace de travail (sa « clé des projets »), la feuille de secours, le mot de passe propre au projet.
 *
 * Tout est lié au dossier, au projet et à l'identifiant de la clé : une enveloppe portée dans un autre dossier ne s'y ouvre pas. Un sceau
 * calculé avec la clé couvre le fichier entier : qui n'a pas la clé ne peut rien y changer sans que ce soit vu à l'ouverture.
 *
 * Fonctions sans disque ni base : `keys.ts` range et pose.
 */
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_KEY_ENVELOPE_VERSION, PROJECT_KEY_FORMAT, PROJECT_KEY_MAX_BYTES, PROJECT_KEY_MAX_PREVIOUS, PROJECT_KEY_MAX_TAKEN, PROJECT_KEY_VERSION } from '../../../core/contracts/project-copy';
import { canonicalJson } from '../../../core/domain/canonical';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { secretPasswordProblem } from '../../../core/domain/workspace-password';
import { PublicKeySchema, RecoveryEnvelopeSchema, sealRecoveryEnvelope, type EnvelopeContext, type RecoveryRecipient, type RecoverySecret } from '../../workspace/recovery-key';
import { base64Of, bind, closedKeyShape, closeKey, copyError, derive, KEY_BYTES, openKey, SCRYPT_COST, PASSWORD_KDF_BOUNDS, passwordKey, SALT_BYTES } from './crypto';

/** Dossier et projet auxquels une clé est liée, d'après la fiche d'identité du dossier ou la base. */
export interface ProjectIdentity {
  folderId: string;
  projectId: string;
}

/** Clé tirée une fois par Espace de travail, gardée dans sa base chiffrée et nulle part ailleurs : elle ouvre la clé de chaque projet. */
export interface ProjectsKey {
  keyId: string;
  key: Buffer;
}

const uuid = z.string().regex(UUID_PATTERN);
const PASSWORD_SALT_BYTES = 16;

const PasswordEnvelopeSchema = z.strictObject({
  kdf: z.literal('scrypt'),
  N: z.number().int().min(PASSWORD_KDF_BOUNDS.minN).max(PASSWORD_KDF_BOUNDS.maxN).refine((n) => Number.isInteger(Math.log2(n))),
  r: z.literal(PASSWORD_KDF_BOUNDS.r),
  p: z.number().int().min(1).max(PASSWORD_KDF_BOUNDS.maxP),
  salt: base64Of(PASSWORD_SALT_BYTES),
  ...closedKeyShape,
});

const KeyFileSchema = z.strictObject({
  format: z.literal(PROJECT_KEY_FORMAT),
  formatVersion: z.union([z.literal(1), z.literal(PROJECT_KEY_VERSION)]),
  folderId: uuid,
  projectId: uuid,
  keyId: uuid,
  envelopes: z.strictObject({
    workspace: z.strictObject({ projectsKeyId: uuid, salt: base64Of(SALT_BYTES), ...closedKeyShape }),
    /** `null` : l'Espace de travail n'a pas de clé de secours. */
    recovery: z.strictObject({ publicKey: PublicKeySchema, envelope: RecoveryEnvelopeSchema }).nullable(),
    /** `null` : le projet n'a pas de mot de passe à lui. */
    password: PasswordEnvelopeSchema.nullable(),
  }),
  /** Clés remplacées par un renouvellement, enfermées par la clé d'aujourd'hui. */
  previous: z.array(z.strictObject({ keyId: uuid, ...closedKeyShape })).max(PROJECT_KEY_MAX_PREVIOUS),
  seal: base64Of(KEY_BYTES),
});
export type ProjectKeyFile = z.infer<typeof KeyFileSchema>;
type Head = Pick<ProjectKeyFile, 'folderId' | 'projectId' | 'keyId'>;

export type KeyFileReading = { kind: 'ok'; file: ProjectKeyFile } | { kind: 'tooNew' } | { kind: 'otherFolder' } | { kind: 'damaged' };

/** Lit un fichier de clé et contrôle qu'il est celui de `expected`. Rien n'est encore ouvert, ni le sceau contrôlé. */
export function parseKeyFile(bytes: Uint8Array | string, expected: ProjectIdentity): KeyFileReading {
  if (bytes.length > PROJECT_KEY_MAX_BYTES) return { kind: 'damaged' };
  let raw: unknown;
  try {
    raw = JSON.parse(typeof bytes === 'string' ? bytes : new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { kind: 'damaged' };
  }
  const head = raw as { format?: unknown; formatVersion?: unknown } | null;
  if (head?.format === PROJECT_KEY_FORMAT && Number.isInteger(head.formatVersion) && (head.formatVersion as number) > PROJECT_KEY_VERSION) return { kind: 'tooNew' };
  const parsed = KeyFileSchema.safeParse(raw);
  if (!parsed.success) return { kind: 'damaged' };
  const file = parsed.data;
  return file.folderId === expected.folderId && file.projectId === expected.projectId ? { kind: 'ok', file } : { kind: 'otherFolder' };
}

/** `found` est `wanted` à qui il manque l'enveloppe de secours ou celle du mot de passe : rien d'autre n'a changé, il suffit de la remettre. */
export const onlyLacksEnvelopes = (found: ProjectKeyFile, wanted: ProjectKeyFile): boolean => {
  const { recovery, password } = found.envelopes;
  const refilled = { ...found, envelopes: { ...found.envelopes, recovery: recovery ?? wanted.envelopes.recovery, password: password ?? wanted.envelopes.password } };
  return canonicalJson(refilled) === canonicalJson(wanted);
};

export const serializeKeyFile = (file: ProjectKeyFile): string => `${JSON.stringify(file, null, 2)}\n`;

/* ------------------------------------------------------------------ Trousseau */

/** Clés d'un projet, tenues le temps d'un geste : celle d'aujourd'hui et celles qu'elle a remplacées. Ne se transforme pas en texte. */
export class ProjectKeyring {
  readonly #keys: ReadonlyMap<string, Buffer>;
  constructor(
    readonly folderId: string,
    readonly projectId: string,
    /** Clé d'aujourd'hui : la seule qui ferme. */
    readonly keyId: string,
    keys: ReadonlyMap<string, Buffer>,
  ) {
    this.#keys = keys;
  }
  has(keyId: string): boolean {
    return this.#keys.has(keyId);
  }
  /** Clé brute, pour l'enfermer ou en tirer une autre ; jamais pour chiffrer un contenu. */
  key(keyId: string = this.keyId): Buffer {
    const key = this.#keys.get(keyId);
    if (!key) throw copyError('unknownKey');
    return key;
  }
  ids(): string[] {
    return [...this.#keys.keys()];
  }
  /** Même trousseau, avec une clé neuve qui ferme désormais ; les autres lisent encore. */
  successor(): ProjectKeyring {
    const keyId = randomUUID();
    return new ProjectKeyring(this.folderId, this.projectId, keyId, new Map([[keyId, randomBytes(KEY_BYTES)], ...this.#keys]));
  }
  /** Lit aussi ce que ferment les clés de `other` ; une clé tenue des deux côtés garde la valeur d'ici. */
  reading(other: ProjectKeyring): ProjectKeyring {
    return new ProjectKeyring(this.folderId, this.projectId, this.keyId, new Map([...other.#keys, ...this.#keys]));
  }
}

/* ------------------------------------------------------------------ Enveloppes */

const boundTo = (h: Head): [string, number, string, string, string] => [PROJECT_KEY_FORMAT, PROJECT_KEY_ENVELOPE_VERSION, h.folderId, h.projectId, h.keyId];
/** Contexte de l'enveloppe de secours : le format figé n'a que trois champs, le dossier et le projet tiennent dans le deuxième. */
const recoveryContext = (h: Head): EnvelopeContext => ({ format: PROJECT_KEY_FORMAT, workspaceId: `dossier:${h.folderId}:${h.projectId}`, keyId: h.keyId });

function workspaceEnvelope(h: Head, key: Buffer, projects: ProjectsKey): ProjectKeyFile['envelopes']['workspace'] {
  const salt = randomBytes(SALT_BYTES);
  const aad = bind('espace', ...boundTo(h), projects.keyId);
  return { projectsKeyId: projects.keyId, salt: salt.toString('base64'), ...closeKey(derive(projects.key, salt, 'enveloppe-espace', ...boundTo(h)), key, aad) };
}

const recoveryEnvelope = (h: Head, key: Buffer, sheet: RecoveryRecipient | null): ProjectKeyFile['envelopes']['recovery'] =>
  sheet && { publicKey: sheet.publicKey, envelope: sealRecoveryEnvelope(sheet, key, recoveryContext(h)) };

type PasswordWrap = Pick<NonNullable<ProjectKeyFile['envelopes']['password']>, 'kdf' | 'N' | 'r' | 'p' | 'salt'>;
const passwordAad = (h: Head, w: PasswordWrap): Buffer => bind('mot-de-passe', ...boundTo(h), w.kdf, w.N, w.r, w.p, w.salt);

async function scryptEnvelope(h: Head, key: Buffer, password: string | null): Promise<ProjectKeyFile['envelopes']['password']> {
  if (password === null) return null;
  const problem = secretPasswordProblem(password, 'projet');
  if (problem) throw new PosError('VALIDATION', problem);
  const salt = randomBytes(PASSWORD_SALT_BYTES);
  const wrap = { kdf: 'scrypt' as const, ...SCRYPT_COST, salt: salt.toString('base64') };
  return { ...wrap, ...closeKey(await passwordKey(password, salt, SCRYPT_COST), key, passwordAad(h, wrap)) };
}

const previousKek = (h: Head, key: Buffer, previousId: string): Buffer => derive(key, Buffer.alloc(0), 'ancienne-cle', ...boundTo(h), previousId);
const previousAad = (h: Head, previousId: string): Buffer => bind('ancienne', ...boundTo(h), previousId);

/* ------------------------------------------------------------------ Sceau */

type Unsealed = Omit<ProjectKeyFile, 'seal'>;
const sealOf = (file: Unsealed, key: Buffer): Buffer => createHmac('sha256', derive(key, Buffer.alloc(0), 'sceau', ...boundTo(file))).update(canonicalJson(file), 'utf8').digest();
const sealed = (file: Unsealed, key: Buffer): ProjectKeyFile => ({ ...file, seal: sealOf(file, key).toString('base64') });

const unsealed = ({ seal: _seal, ...file }: ProjectKeyFile): Unsealed => file;

/** Trousseau d'un fichier dont une enveloppe vient de donner `key`. Sceau faux : le fichier a été modifié, il n'est pas suivi. */
function ringOf(file: ProjectKeyFile, key: Buffer): ProjectKeyring {
  if (key.length !== KEY_BYTES || !timingSafeEqual(sealOf(unsealed(file), key), Buffer.from(file.seal, 'base64'))) throw copyError('keyAltered');
  const keys = new Map([[file.keyId, key]]);
  for (const p of file.previous) {
    const opened = openKey(previousKek(file, key, p.keyId), p, previousAad(file, p.keyId));
    if (!opened || keys.has(p.keyId)) throw copyError('keyAltered');
    keys.set(p.keyId, opened);
  }
  return new ProjectKeyring(file.folderId, file.projectId, file.keyId, keys);
}

/* ------------------------------------------------------------------ Ouvrir */

/** Chaque ouverture rend `null` si l'enveloppe ne s'ouvre pas (absente, autre clé, abîmée), et lève `keyAltered` si le sceau est faux. */
export function openWithWorkspace(file: ProjectKeyFile, projects: ProjectsKey): ProjectKeyring | null {
  const e = file.envelopes.workspace;
  if (e.projectsKeyId !== projects.keyId) return null;
  const key = openKey(derive(projects.key, Buffer.from(e.salt, 'base64'), 'enveloppe-espace', ...boundTo(file)), e, bind('espace', ...boundTo(file), projects.keyId));
  return key && ringOf(file, key);
}

export function openWithRecovery(file: ProjectKeyFile, secret: RecoverySecret): ProjectKeyring | null {
  const key = file.envelopes.recovery && secret.open(file.envelopes.recovery.envelope, recoveryContext(file));
  return key && ringOf(file, key);
}

export async function openWithPassword(file: ProjectKeyFile, password: string): Promise<ProjectKeyring | null> {
  const e = file.envelopes.password;
  if (!e) return null;
  const key = openKey(await passwordKey(password, Buffer.from(e.salt, 'base64'), e), e, passwordAad(file, e));
  return key && ringOf(file, key);
}

/** Avec une clé déjà tenue sous le même identifiant : ce dossier a servi à cet Espace de travail, et un autre l'a repris depuis. */
export const openWithKnown = (file: ProjectKeyFile, known: ProjectKeyring): ProjectKeyring | null => (known.has(file.keyId) ? ringOf(file, known.key(file.keyId)) : null);

/* ------------------------------------------------------------------ Fermer */

/** Clé neuve pour un dossier de projet, ouverte par l'Espace de travail et par la feuille de secours s'il y en a une. */
export function drawProjectKey({ folderId, projectId }: ProjectIdentity, projects: ProjectsKey, sheet: RecoveryRecipient | null): ProjectKeyFile {
  const key = randomBytes(KEY_BYTES);
  const head = { folderId, projectId, keyId: randomUUID() };
  const envelopes = { workspace: workspaceEnvelope(head, key, projects), recovery: recoveryEnvelope(head, key, sheet), password: null };
  return sealed({ format: PROJECT_KEY_FORMAT, formatVersion: PROJECT_KEY_VERSION, ...head, envelopes, previous: [] }, key);
}

/** Même fichier, dit de la version d'aujourd'hui ; `null` : il l'est déjà. Aucune enveloppe ne change, le mot de passe n'est pas à redonner. */
export const raisedKeyFile = (file: ProjectKeyFile, ring: ProjectKeyring): ProjectKeyFile | null =>
  file.formatVersion === PROJECT_KEY_VERSION ? null : sealed({ ...unsealed(file), formatVersion: PROJECT_KEY_VERSION }, ring.key());

/** Même fichier, tel que la version 1 l'écrivait : pour reconnaître dans le dossier un fichier d'avant, posé à moitié ou sans une enveloppe. */
export const formerKeyFile = (file: ProjectKeyFile, ring: ProjectKeyring): ProjectKeyFile => sealed({ ...unsealed(file), formatVersion: 1 }, ring.key());

/** Même clé, enveloppe de secours refermée pour `sheet` (`null` : retirée). */
export function withRecoverySheet(file: ProjectKeyFile, ring: ProjectKeyring, sheet: RecoveryRecipient | null): ProjectKeyFile {
  return sealed({ ...unsealed(file), envelopes: { ...file.envelopes, recovery: recoveryEnvelope(file, ring.key(), sheet) } }, ring.key());
}

/** Même clé, mot de passe du projet choisi, changé ou retiré (`null`). */
export async function keyFileWithPassword(file: ProjectKeyFile, ring: ProjectKeyring, password: string | null): Promise<ProjectKeyFile> {
  return sealed({ ...unsealed(file), envelopes: { ...file.envelopes, password: await scryptEnvelope(file, ring.key(), password) } }, ring.key());
}

const closePrevious = (h: Head, key: Buffer, keys: readonly [string, Buffer][]): ProjectKeyFile['previous'] => {
  if (keys.length > PROJECT_KEY_MAX_PREVIOUS) throw new PosError('VALIDATION', `Le fichier de clé de ce projet garde déjà ${PROJECT_KEY_MAX_PREVIOUS} anciennes clés. Il ne peut plus en recevoir. Ramenez le projet dans l’Espace de travail, puis rangez-le de nouveau : il aura une clé neuve.`);
  return keys.map(([keyId, previous]) => ({ keyId, ...closeKey(previousKek(h, key, keyId), previous, previousAad(h, keyId)) }));
};

/**
 * Fichier trouvé dans le dossier et ouvert par `ring`, repris par un Espace de travail dont la base ne le connaissait pas : même clé et même
 * mot de passe, enveloppes de l'Espace de travail et de la feuille refaites d'après la base, et les clés que la base (`known`) avait déjà.
 *
 * Qui connaît le mot de passe du projet peut écrire un tel fichier. Une clé que la base connaît sous le même identifiant l'emporte donc :
 * une autre valeur dans le fichier le fait refuser. Plus de `most` anciennes clés, dont des inconnues, aussi.
 */
export function takeOverKeyFile(file: ProjectKeyFile, ring: ProjectKeyring, known: ProjectKeyring | null, to: { projects: ProjectsKey; sheet: RecoveryRecipient | null }, most = PROJECT_KEY_MAX_TAKEN): ProjectKeyFile {
  const key = ring.key();
  const envelopes = { ...file.envelopes, workspace: workspaceEnvelope(file, key, to.projects), recovery: recoveryEnvelope(file, key, to.sheet) };
  const all = new Map((known?.ids() ?? []).map((id) => [id, known!.key(id)] as const));
  const before = all.size;
  for (const id of ring.ids()) {
    if (all.get(id)?.equals(ring.key(id)) === false) throw copyError('keyAltered');
    all.set(id, ring.key(id));
  }
  if (all.size > before && all.size - 1 > most) throw copyError('keyCrowded');
  all.delete(file.keyId);
  return sealed({ ...unsealed(file), envelopes, previous: closePrevious(file, key, [...all]) }, key);
}

/** Même clé, même mot de passe, enveloppe de l'Espace de travail refermée pour `projects`. */
export const resealedForWorkspace = (file: ProjectKeyFile, ring: ProjectKeyring, projects: ProjectsKey): ProjectKeyFile =>
  sealed({ ...unsealed(file), envelopes: { ...file.envelopes, workspace: workspaceEnvelope(file, ring.key(), projects) } }, ring.key());

/**
 * Clé neuve, sans mot de passe ; les anciennes, enfermées par elle, lisent encore ce qu'elles ont fermé. `keep` : n'en garder que les plus
 * récentes, au lieu de refuser quand la place manque. `next` : trousseau dont la clé neuve a déjà servi.
 */
export function renewedKeyFile(file: ProjectKeyFile, ring: ProjectKeyring, to: { projects: ProjectsKey; sheet: RecoveryRecipient | null }, keep?: number, next = ring.successor()): { file: ProjectKeyFile; ring: ProjectKeyring } {
  const key = next.key();
  const head = { folderId: file.folderId, projectId: file.projectId, keyId: next.keyId };
  const envelopes = { workspace: workspaceEnvelope(head, key, to.projects), recovery: recoveryEnvelope(head, key, to.sheet), password: null };
  // Celle d'aujourd'hui d'abord, puis de la plus récente à la plus ancienne.
  const previous = closePrevious(head, key, ring.ids().slice(0, keep).map((id) => [id, ring.key(id)]));
  const made = sealed({ format: PROJECT_KEY_FORMAT, formatVersion: PROJECT_KEY_VERSION, ...head, envelopes, previous }, key);
  return { file: made, ring: ringOf(made, key) };
}

/**
 * Clé neuve pour un seul projet. Le mot de passe est à redonner : le renouvellement sert justement à écarter qui connaissait l'ancien. Il
 * n'écarte pas qui a la clé des projets (une ancienne sauvegarde et son mot de passe) : `renewEveryKey` la remplace aussi.
 */
export async function renewProjectKey(file: ProjectKeyFile, ring: ProjectKeyring, { password, ...to }: { projects: ProjectsKey; sheet: RecoveryRecipient | null; password: string | null }): Promise<ProjectKeyFile> {
  const next = renewedKeyFile(file, ring, to);
  return password === null ? next.file : keyFileWithPassword(next.file, next.ring, password);
}
