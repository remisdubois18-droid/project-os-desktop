/**
 * Durcissement des ACL NTFS sous Windows (CH-102, constat SEC-D-5, décision : ACL = utilisateur
 * courant + SYSTEM seulement). Sous POSIX, les modes 0700/0600 posés à la création jouent le même
 * rôle ; sous Windows, `mode` est ignoré et la seule protection était le profil de l'utilisateur.
 *
 * Forme choisie : `icacls <chemin> /inheritance:r /grant:r "*<SID>:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F"`
 * (`:F` seul pour un fichier) — héritage **retiré** (`/inheritance:r`, les ACE héritées disparaissent)
 * puis deux attributions explicites : le compte courant (par SID, jamais par nom : un compte renommé
 * ou de domaine garde son accès) et SYSTEM (`S-1-5-18`, constante universelle). SYSTEM couvre les
 * outils légitimes qui tournent en service : antivirus, indexation Windows Search, VSS — ils ne sont
 * pas exclus. Le groupe Administrateurs n'est **pas** accordé : un autre compte administrateur devra
 * prendre possession (action élevée et traçable) pour lire — c'est voulu (limite documentée).
 *
 * Pas de `/T` : NTFS propage de lui-même les ACE **héritables** d'un dossier à toute sa descendance
 * lorsque sa DACL est réécrite (vérifié sous Windows 11 : un fichier déjà présent reçoit les ACE
 * héritées nouvelles ; seules les ACE **explicites** posées sur un enfant et les sous-arbres dont
 * l'héritage est désactivé survivent — choix : respecter les droits explicitement posés par
 * l'utilisateur, documenté). Les fichiers créés ensuite héritent des deux ACE : aucun rattrapage
 * n'est nécessaire sur le contenu.
 *
 * Marqueur `.project-os-acl` à la racine d'un dossier durci : la propagation coûte ~0,2 ms/fichier,
 * le marqueur (lié au chemin et au SID) saute le rattrapage tant que le dossier n'a pas bougé. Il
 * n'est **jamais exporté** (hors `files/`, voir la liste des entrées d'archive) : une `.posbackup`
 * restaurée ne l'emporte pas et est redurcie à l'ouverture — elle hérite d'abord les ACL du dossier
 * cible. Un espace **copié** emporte le marqueur mais à un autre chemin : re-durcissement à
 * l'ouverture. Un espace **déplacé** sur le même volume garde ses ACL (mêmes objets) ; déplacé sur un
 * autre poste, les SID ne correspondent plus à un compte local : l'ouverture échoue en « accès
 * refusé » (expliqué, `workspace/fs-failure.ts`) — voulu, la réparation appartient à l'utilisateur.
 *
 * Relecture de la DACL **réelle** après la pose (recette Windows hébergée du 2026-10-15) : sur ce poste
 * (compte administrateur RID 500) le groupe Administrateurs (`BA`) est resté attribué avec `(OI)(CI)F` à côté
 * du compte et de SYSTEM, contre la décision ci-dessus. L'origine exacte n'est pas établie — attribution
 * **explicite** préexistante (`/inheritance:r` ne retire que les ACE héritées, `/grant:r` ne remplace que les
 * principaux nommés) ou héritage converti en explicite — et le résultat ne doit pas en dépendre. La DACL est
 * donc relue (`icacls /save`, SDDL, indépendante de la langue du poste) : toute attribution à un autre
 * principal que le compte courant et SYSTEM est retirée (`/remove`, propagé par NTFS à la descendance), puis
 * la DACL est relue une seconde fois. Un reliquat qui résiste est un **échec dit** (`failed`), pas un
 * durcissement annoncé ; si la relecture elle-même est impossible, la pose reste rendue `applied` (aucun
 * échec inventé).
 *
 * Échec `icacls` : jamais silencieux — statut rendu à l'appelant, qui l'inscrit au journal de
 * l'espace (`security.acl.*`) ou l'affiche `[securite]` sur la console du poste ; l'ouverture et la
 * création continuent (un partage réseau où l'utilisateur ne peut réécrire les DACL ne doit pas
 * être cassé — décision du chantier). Volume non-NTFS (FAT32, exFAT, UDF…) : repli documenté —
 * `icacls` ne s'y applique pas, la protection retombe à l'emplacement du dossier.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, parse, resolve } from 'node:path';

/** SID universel du compte SYSTEM (`AUTORITE NT\Système`), indépendant de la langue du poste. */
export const SYSTEM_SID = 'S-1-5-18';

/**
 * Marqueur écrit à la racine d'un dossier durci (espace, dossier des réglages, dossier d'un point) :
 * saute le rattrapage tant que le dossier est au même chemin sous le même compte. Non exporté.
 */
export const ACL_MARKER_FILE = '.project-os-acl';

/** Systèmes de fichiers auxquels `icacls` s'applique : NTFS, et ReFS (DACL prises en charge). */
const ACL_FILE_SYSTEMS = new Set(['NTFS', 'REFS']);

/** Statut rendu par le durcissement : jamais d'exception (le confort ne casse jamais l'ouverture). */
export type AclStatus =
  | { kind: 'applied'; repeat?: boolean }
  | { kind: 'skipped' }
  | { kind: 'unsupported'; fileSystem: string | null; repeat?: boolean }
  | { kind: 'unavailable'; reason: string; repeat?: boolean }
  | { kind: 'failed'; reason: string; repeat?: boolean };

export type AclResult = AclStatus & { path: string };

/** Dernière ligne utile d'une sortie `icacls`/outil, bornée (accents possibles, texte du poste). */
const tail = (s: string) => s.trim().split(/\r?\n/).filter((l) => l.trim().length > 0).slice(-2).join(' | ').slice(0, 300);

/* ------------------------------------------------------------------ identité du compte courant */

let cachedUserSid: string | null | undefined;

/**
 * Outil de `System32` par chemin absolu : un exécutable POSIX du même nom en tête de `PATH`
 * (`whoami.exe` de Git for Windows rejette `/user` et masque celui de Windows — l'environnement de
 * vérification du projet le met justement en premier) rendrait le service silencieusement
 * indisponible. Repli sur le nom nu si `System32` est introuvable.
 */
function systemTool(name: string): string {
  const root = process.env.SystemRoot;
  return root ? join(root, 'System32', name) : name;
}

/** SID bien formé : révision 1, autorité (≤ 2^48 − 1), 1 à 15 sous-autorités (≤ 2^32 − 1 chacune). */
const SID_SHAPE = /^S-1-(\d{1,15})((?:-\d{1,10}){1,15})$/;

/** Vrai pour un SID Windows bien formé, quelle que soit son autorité (`S-1-5-…` local/domaine, `S-1-12-1-…` Entra ID). */
export function isWellFormedSid(sid: string): boolean {
  const m = SID_SHAPE.exec(sid);
  if (!m) return false;
  if (Number(m[1]) > 2 ** 48 - 1) return false;
  return m[2]!.slice(1).split('-').every((part) => Number(part) <= 2 ** 32 - 1);
}

/**
 * SID lu dans la sortie de `whoami /user` (tableau « Nom d'utilisateur / SID », dans la langue du
 * poste) : **dernière colonne** de la ligne du compte. Toute autorité est acceptée — compte local
 * ou de domaine (`S-1-5-21-…`), compte Entra ID / Azure AD (`S-1-12-1-…`, revue du 2026-10-14
 * zone 1 M-3 : l'ancienne lecture `S-1-5-…` seule laissait ces postes sans aucun durcissement).
 * Le nom du compte (qui peut contenir espaces ou chiffres) n'est jamais pris pour le SID. `null`
 * quand aucune ligne ne se termine par un SID bien formé.
 */
export function parseWhoamiUserSid(stdout: string): string | null {
  for (const line of stdout.split(/\r?\n/)) {
    // Colonnes séparées par des blancs (tableau) ou des virgules (`/fo csv`) — interdites dans un nom de compte Windows.
    const last = line.trim().split(/[\s,]+/).pop() ?? '';
    const candidate = last.replace(/^"|"$/g, '');
    if (isWellFormedSid(candidate)) return candidate;
  }
  return null;
}

/**
 * SID de l'utilisateur courant (`whoami /user`, lu une fois par processus) : la subvention par SID
 * survit au renommage du compte et n'exige ni `DOMAINE\` ni nom lisible. `null` hors Windows ou si
 * l'identité n'a pas pu être relevée (le durcissement se refuse alors plutôt que d'accorder mal).
 */
export function currentUserSid(): string | null {
  if (cachedUserSid !== undefined) return cachedUserSid;
  if (process.platform !== 'win32') return (cachedUserSid = null);
  for (const exe of [systemTool('whoami.exe'), 'whoami']) {
    try {
      const r = spawnSync(exe, ['/user'], { encoding: 'utf8', timeout: 10_000, windowsHide: true });
      const sid = parseWhoamiUserSid(r.stdout ?? '');
      if (r.status === 0 && sid) return (cachedUserSid = sid);
      if (exe === 'whoami' || (r.error as { code?: unknown } | undefined)?.code !== 'ENOENT') break;
    } catch {
      break;
    }
  }
  return (cachedUserSid = null);
}

/* ------------------------------------------------------------------ système de fichiers du volume */

const fsCache = new Map<string, string | null>();

/**
 * Lettre du volume d'un chemin Windows (`C:` ; `D:`), y compris derrière un préfixe `\\?\` ;
 * `null` pour un chemin UNC ou irrésolu (le type du volume est alors indéterminable : tentative).
 */
export function volumeDriveLetter(path: string): string | null {
  const root = parse(resolve(path)).root.replace(/^\\\\\?\\/, '');
  const m = /^([A-Za-z]):/.exec(root);
  return m ? `${m[1]!.toUpperCase()}:` : null;
}

/**
 * Type du système de fichiers du volume (`NTFS`, `FAT32`, `exFAT`, `ReFS`, `UDF`…) par CIM
 * (`Win32_LogicalDisk`), une fois par lettre de volume : ~0,3 s au premier appel seulement. `null`
 * quand indéterminable (UNC, lecteur réseau mappé, PowerShell indisponible) — `icacls` est alors
 * tenté : un partage Windows accepte les DACL, un volume sans ACL échouera lisiblement.
 */
export function volumeFileSystem(path: string): string | null {
  if (process.platform !== 'win32') return null;
  const letter = volumeDriveLetter(path);
  if (letter === null) return null;
  if (!fsCache.has(letter)) {
    let fs: string | null = null;
    try {
      const root = process.env.SystemRoot;
      const exe = root ? join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : 'powershell.exe';
      const r = spawnSync(
        exe,
        ['-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='${letter}'" | Select-Object -First 1).FileSystem`],
        { encoding: 'utf8', timeout: 15_000, windowsHide: true },
      );
      if (r.status === 0) fs = (r.stdout ?? '').trim().toUpperCase() || null;
    } catch {
      /* indéterminable : tentative malgré tout */
    }
    fsCache.set(letter, fs);
  }
  return fsCache.get(letter)!;
}

/** Vrai quand `icacls` peut poser des ACL sur ce type de volume ; `null` (inconnu) : tentative. */
export function aclSupportedFileSystem(fileSystem: string | null): boolean {
  return fileSystem === null || ACL_FILE_SYSTEMS.has(fileSystem.toUpperCase());
}

/* ------------------------------------------------------------------ marqueur */

interface AclMarker {
  v: 1;
  directory: string;
  sid: string;
  at: string;
}

/** Marqueur lu à la racine d'un dossier durci ; `null` absent ou illisible (jamais une erreur). */
export function readAclMarker(directory: string): AclMarker | null {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(directory, ACL_MARKER_FILE), 'utf8'));
    const m = raw as Partial<AclMarker> | null;
    return m && m.v === 1 && typeof m.directory === 'string' && typeof m.sid === 'string' && typeof m.at === 'string' ? (m as AclMarker) : null;
  } catch {
    return null;
  }
}

/** Marqueur posé après durcissement réussi (atomique : temporaire puis renommage ; sans effet si impossible). */
function writeAclMarker(directory: string, sid: string): void {
  try {
    const file = join(directory, ACL_MARKER_FILE);
    const tmp = `${file}.tmp-${process.pid}`;
    const marker: AclMarker = { v: 1, directory: resolve(directory), sid, at: new Date().toISOString() };
    writeFileSync(tmp, `${JSON.stringify(marker, null, 2)}\n`, 'utf8');
    renameSync(tmp, file);
  } catch {
    /* marqueur non posé : le prochain passage redurcira, rien n'est perdu */
  }
}

/* ------------------------------------------------------------------ DACL réelle (relecture, conformité) */

/** Attribution `(type;drapeaux;droits;;;principal)` d'une DACL en SDDL. */
export interface DaclEntry {
  type: string;
  flags: string;
  rights: string;
  /** Alias SDDL (`SY`, `BA`, `LA`…) ou SID littéral, tel que Windows l'écrit. */
  trustee: string;
}

export interface ParsedDacl {
  /** Héritage bloqué (`P` dans les drapeaux de contrôle : `D:PAI(…)`). */
  protected: boolean;
  entries: DaclEntry[];
}

/** Début d'une ACE : ses six premiers champs (une condition éventuelle, après le principal, est ignorée). */
const ACE_START = /\((\w+);([^;()]*);([^;()]*);[^;()]*;[^;()]*;([^;()]*)(?=[;)])/g;

/** Lit la partie `D:` d'une SDDL (celle que rend `icacls /save`). Pure, jamais d'exception. */
export function parseDacl(sddl: string): ParsedDacl {
  const start = sddl.indexOf('D:');
  if (start < 0) return { protected: false, entries: [] };
  let body = sddl.slice(start + 2);
  const sacl = body.indexOf('S:');
  if (sacl >= 0) body = body.slice(0, sacl);
  const controls = /^[A-Z]*/.exec(body)?.[0] ?? '';
  const entries: DaclEntry[] = [];
  for (const m of body.matchAll(ACE_START)) entries.push({ type: m[1]!, flags: m[2]!, rights: m[3]!, trustee: m[4]! });
  return { protected: controls.includes('P'), entries };
}

/**
 * Alias SDDL **universels** (identiques sur tous les postes, norme SDDL) → SID : de quoi désigner à `icacls`
 * un principal que la SDDL nomme par son alias. `SY` (SYSTEM) en est absent : il est conservé, jamais retiré.
 * Les alias relatifs au poste ou au domaine (`LA`, `LG`, `DA`…) n'ont pas de SID fixe : non listés.
 */
const SDDL_ALIAS_SIDS: Readonly<Record<string, string>> = {
  AC: 'S-1-15-2-1', // Tous les packages d'application
  AN: 'S-1-5-7', // Ouverture de session anonyme
  AU: 'S-1-5-11', // Utilisateurs authentifiés
  BA: 'S-1-5-32-544', // Administrateurs
  BG: 'S-1-5-32-546', // Invités
  BO: 'S-1-5-32-551', // Opérateurs de sauvegarde
  BU: 'S-1-5-32-545', // Utilisateurs
  CG: 'S-1-3-1', // Groupe créateur
  CO: 'S-1-3-0', // Propriétaire créateur
  ED: 'S-1-5-9', // Contrôleurs de domaine d'entreprise
  IU: 'S-1-5-4', // Interactif
  LS: 'S-1-5-19', // Service local
  MU: 'S-1-5-32-558', // Utilisateurs de l'analyseur de performances
  NO: 'S-1-5-32-556', // Opérateurs de configuration réseau
  NS: 'S-1-5-20', // Service réseau
  NU: 'S-1-5-2', // Réseau
  OW: 'S-1-3-4', // Droits du propriétaire
  PO: 'S-1-5-32-550', // Opérateurs d'impression
  PS: 'S-1-5-10', // Soi-même
  PU: 'S-1-5-32-547', // Utilisateurs avec pouvoir
  RC: 'S-1-5-12', // Code restreint
  RD: 'S-1-5-32-555', // Utilisateurs du Bureau à distance
  RE: 'S-1-5-32-552', // Réplicateurs
  RU: 'S-1-5-32-554', // Accès compatible pré-Windows 2000
  SO: 'S-1-5-32-549', // Opérateurs de serveur
  SU: 'S-1-5-6', // Ouverture de session de service
  WD: 'S-1-1-0', // Tout le monde
};

/**
 * Alias SDDL d'un **compte** (et non d'un groupe) relatif au poste : `LA` = administrateur local (RID 500),
 * `LG` = invité local (RID 501). Windows écrit `LA` à la place du SID complet quand le compte courant est
 * le compte administrateur intégré — cas du poste hébergé de recette, où la comparaison de chaînes des
 * essais cherchait `S-1-5-21-…-500` et ne le trouvait pas.
 */
const RELATIVE_ACCOUNT_RIDS: Readonly<Record<string, string>> = { LA: '500', LG: '501' };

/** SID désigné par un principal de SDDL ; `null` si l'alias est relatif au poste ou au domaine (non résoluble ici). */
export function trusteeSid(trustee: string): string | null {
  if (isWellFormedSid(trustee)) return trustee;
  return SDDL_ALIAS_SIDS[trustee.toUpperCase()] ?? null;
}

/**
 * Vrai si le principal de la SDDL désigne le compte courant : son SID littéral, ou l'alias `LA`/`LG` quand
 * le SID du compte est celui d'un compte de RID 500/501. Limite consignée : pour un compte de **domaine** de
 * RID 500, `LA` (l'administrateur local, autre compte) serait pris pour lui ; une telle ACE explicite ne
 * peut venir que d'un tiers, et ce compte local n'a de toute façon pas les droits du compte courant.
 */
export function isCurrentUserTrustee(trustee: string, userSid: string): boolean {
  const t = trustee.toUpperCase();
  const u = userSid.toUpperCase();
  if (t === u) return true;
  const rid = RELATIVE_ACCOUNT_RIDS[t];
  return rid !== undefined && u.startsWith('S-1-5-21-') && u.endsWith(`-${rid}`);
}

/**
 * Principaux de la DACL autres que le compte courant et SYSTEM, dans l'ordre de la SDDL, sans doublon :
 * ce que le durcissement (« compte courant + SYSTEM, seulement ») ne doit jamais laisser.
 */
export function foreignTrustees(entries: readonly DaclEntry[], userSid: string): string[] {
  const out: string[] = [];
  for (const { trustee } of entries) {
    if (trustee.toUpperCase() === 'SY' || trustee === SYSTEM_SID || isCurrentUserTrustee(trustee, userSid)) continue;
    if (!out.includes(trustee)) out.push(trustee);
  }
  return out;
}

/** DACL réelle d'un chemin, lue par `icacls /save` (UTF-16LE, ligne 2 = SDDL) ; `null` si la lecture échoue. */
function readDacl(path: string): ParsedDacl | null {
  const out = join(tmpdir(), `pos-acl-save-${randomBytes(6).toString('hex')}.txt`);
  try {
    const r = spawnSync(systemTool('icacls.exe'), [path, '/save', out], { encoding: 'utf8', timeout: 30_000, windowsHide: true });
    if (r.error || r.status !== 0) return null;
    const lines = readFileSync(out, 'utf16le').replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
    const sddl = lines[1] ?? '';
    return sddl.includes('D:') ? parseDacl(sddl) : null;
  } catch {
    return null;
  } finally {
    try {
      rmSync(out, { force: true });
    } catch {
      /* temporaire resté : sans conséquence */
    }
  }
}

/* ------------------------------------------------------------------ exécution d'icacls */

/** Chemins dont un statut a déjà été rendu dans ce processus (`repeat` au second passage). */
const seen = new Set<string>();

function report(path: string, status: AclStatus): AclStatus {
  if (status.kind === 'applied' || status.kind === 'skipped') return status;
  const key = `${status.kind}${resolve(path)}`;
  const repeat = seen.has(key);
  seen.add(key);
  return { ...status, repeat };
}

/**
 * `icacls` « utilisateur courant + SYSTEM seulement » sur un dossier (attributions héritables
 * `(OI)(CI)` : la descendance présente est normalisée par propagation, les enfants futurs héritent)
 * ou un fichier (`F`), puis relecture de la DACL réelle et retrait de tout autre principal. Jamais d'exception.
 */
function runIcacls(path: string, sid: string, dir: boolean): AclStatus {
  const grant = dir ? `${sid}:(OI)(CI)F` : `${sid}:F`;
  const grantSystem = dir ? `${SYSTEM_SID}:(OI)(CI)F` : `${SYSTEM_SID}:F`;
  const applied = icacls([path, '/inheritance:r', '/grant:r', `*${grant}`, `*${grantSystem}`]);
  return applied.kind === 'applied' ? retireForeignTrustees(path, sid) : applied;
}

/**
 * Relit la DACL posée et retire toute attribution à un autre principal que le compte courant et SYSTEM
 * (voir l'en-tête : `/inheritance:r` + `/grant:r` ne l'assurent pas à eux seuls), puis relit pour confirmer.
 * Rend `applied` si la DACL est conforme ou si elle n'a pas pu être relue (état inconnu, pas d'échec inventé) ;
 * `failed` si un principal étranger ne peut pas être retiré ou subsiste.
 */
function retireForeignTrustees(path: string, sid: string): AclStatus {
  const before = readDacl(path);
  if (!before) return { kind: 'applied' };
  const foreign = foreignTrustees(before.entries, sid);
  if (foreign.length === 0) return { kind: 'applied' };
  for (const trustee of foreign) {
    const other = trusteeSid(trustee);
    // Jamais le compte courant ni SYSTEM (une table erronée ne doit pas pouvoir les retirer) ; alias relatif au
    // poste ou au domaine : pas de SID à désigner à icacls.
    if (!other || other.toUpperCase() === sid.toUpperCase() || other === SYSTEM_SID) {
      return { kind: 'failed', reason: `l’accès reste ouvert à « ${trustee} », qui ne peut pas être retiré automatiquement` };
    }
    const removed = icacls([path, '/remove', `*${other}`]);
    if (removed.kind !== 'applied') return removed;
  }
  const after = readDacl(path);
  if (!after) return { kind: 'applied' };
  const left = foreignTrustees(after.entries, sid);
  return left.length === 0
    ? { kind: 'applied' }
    : { kind: 'failed', reason: `l’accès reste ouvert à d’autres comptes que le compte courant et SYSTEM (${left.join(', ')})` };
}

/** Une commande `icacls` (System32, chemin absolu) : statut lisible, jamais d'exception. */
function icacls(args: string[]): AclStatus {
  try {
    const r = spawnSync(systemTool('icacls.exe'), args, {
      encoding: 'utf8',
      timeout: 60_000,
      windowsHide: true,
    });
    if (r.error) {
      const code = (r.error as { code?: unknown }).code;
      return code === 'ENOENT'
        ? { kind: 'unavailable', reason: 'icacls est introuvable sur ce poste' }
        : { kind: 'failed', reason: `icacls n'a pas pu être lancé : ${r.error.message}` };
    }
    if (r.status !== 0) return { kind: 'failed', reason: tail(`${r.stdout ?? ''}\n${r.stderr ?? ''}`) || `icacls a retourné le code ${String(r.status)}` };
    return { kind: 'applied' };
  } catch (e) {
    return { kind: 'failed', reason: e instanceof Error ? e.message : String(e) };
  }
}

/* ------------------------------------------------------------------ points d'entrée */

/**
 * Durcit un **dossier** existant sous Windows : ACL « compte courant + SYSTEM » sur le dossier et,
 * par propagation NTFS, sur toute la descendance (ACE héritées remplacées ; explicites conservées,
 * sous-arbres à héritage coupé ignorés). Sautée quand le marqueur prouve le durcissement au même
 * chemin sous le même compte. Jamais d'exception, jamais hors Windows.
 */
export function hardenDirectory(directory: string): AclStatus {
  if (process.platform !== 'win32') return { kind: 'skipped' };
  if (!isAbsolute(directory)) return report(directory, { kind: 'failed', reason: 'chemin relatif refusé' });
  const sid = currentUserSid();
  if (!sid) return report(directory, { kind: 'unavailable', reason: 'le compte Windows courant n’a pas pu être identifié (whoami)' });
  try {
    if (!existsSync(directory) || !statSync(directory).isDirectory()) {
      return report(directory, { kind: 'failed', reason: 'le dossier est introuvable' });
    }
  } catch (e) {
    return report(directory, { kind: 'failed', reason: `le dossier est illisible : ${e instanceof Error ? e.message : String(e)}` });
  }
  const marker = readAclMarker(directory);
  if (marker && resolve(marker.directory) === resolve(directory) && marker.sid === sid) return { kind: 'skipped' };
  const fs = volumeFileSystem(directory);
  if (!aclSupportedFileSystem(fs)) return report(directory, { kind: 'unsupported', fileSystem: fs });
  const status = runIcacls(directory, sid, true);
  if (status.kind === 'applied') writeAclMarker(directory, sid);
  return report(directory, status);
}

/**
 * Durcit un **fichier** sous Windows (ex. un coffre `.posvault` déclaré hors du dossier des réglages) :
 * ACL « compte courant + SYSTEM », héritage retiré. Idempotent, sans marqueur ; jamais d'exception.
 */
export function hardenFile(path: string): AclStatus {
  if (process.platform !== 'win32') return { kind: 'skipped' };
  if (!isAbsolute(path)) return report(path, { kind: 'failed', reason: 'chemin relatif refusé' });
  const sid = currentUserSid();
  if (!sid) return report(path, { kind: 'unavailable', reason: 'le compte Windows courant n’a pas pu être identifié (whoami)' });
  try {
    if (!existsSync(path)) return report(path, { kind: 'failed', reason: 'le fichier est introuvable' });
    if (!statSync(path).isFile()) return report(path, { kind: 'failed', reason: 'le chemin n’est pas un fichier' });
  } catch (e) {
    return report(path, { kind: 'failed', reason: `le fichier est illisible : ${e instanceof Error ? e.message : String(e)}` });
  }
  const fs = volumeFileSystem(path);
  if (!aclSupportedFileSystem(fs)) return report(path, { kind: 'unsupported', fileSystem: fs });
  return report(path, runIcacls(path, sid, false));
}

/* ------------------------------------------------------------------ dossier des réglages du poste */

/**
 * Chemin déclaré du coffre applicatif (`vault.json` du poste, écrit par `app/vault.ts` — lu ici en
 * défensive, sans importer le module) : `null` s'il n'y a pas de coffre applicatif déclaré.
 */
export function declaredVaultPath(settingsDir: string): string | null {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(settingsDir, 'vault.json'), 'utf8'));
    const path = (raw as { vault?: { path?: unknown } | null } | null)?.vault?.path;
    return typeof path === 'string' && isAbsolute(path) ? path : null;
  } catch {
    return null;
  }
}

/**
 * Durcissement du dossier des réglages du poste (`settingsDir`, en pratique `userData` d'Electron —
 * `secrets.json`, `*.posvault`, `vault.json`, `settings.json`, `hosting/etat-initial-*.zip`, jetons) :
 * le dossier est durci, la propagation NTFS normalise les fichiers sensibles existants et tout
 * fichier créé ensuite hérite les deux ACE. Le coffre applicatif **déclaré hors du dossier** est
 * durci à part (son dossier parent n'est jamais touché : il appartient à l'utilisateur).
 * Rend le statut de chaque cible pour l'affichage `[securite]` du processus principal.
 */
export function hardenStationStorage(settingsDir: string): AclResult[] {
  try {
    mkdirSync(settingsDir, { recursive: true });
  } catch {
    /* le durcissement dira lui-même l'échec lisiblement */
  }
  const out: AclResult[] = [{ path: settingsDir, ...hardenDirectory(settingsDir) }];
  const vault = declaredVaultPath(settingsDir);
  if (vault && resolve(dirname(vault)) !== resolve(settingsDir)) out.push({ path: vault, ...hardenFile(vault) });
  return out;
}

/* ------------------------------------------------------------------ journal et affichage */

/** Résumé lisible d'un statut, pour le journal de l'espace ou le `[securite]` du poste. */
export function aclStatusMessage(path: string, status: AclStatus): string {
  switch (status.kind) {
    case 'applied':
      return 'Droits NTFS durcis (accès limité au compte courant et à SYSTEM).';
    case 'skipped':
      return 'Droits NTFS déjà durcis.';
    case 'unsupported':
      return `Droits NTFS non appliqués sur « ${path} » : le volume n’est pas NTFS${status.fileSystem ? ` (${status.fileSystem})` : ''} — la confidentialité du dossier repose sur son emplacement.`;
    case 'unavailable':
      return `Droits NTFS non appliqués sur « ${path} » : ${status.reason}.`;
    case 'failed':
      return `Le durcissement des droits NTFS de « ${path} » a échoué : ${status.reason}.`;
  }
}

/**
 * Action de journal pour un statut, ou `null` (déjà durci, ou anomalie déjà dite dans ce
 * processus) : `security.acl.*`, même convention que `security.vault.*` (CH-87).
 */
export function aclJournalAction(status: AclStatus): 'security.acl.hardened' | 'security.acl.unsupported' | 'security.acl.failed' | null {
  if ('repeat' in status && status.repeat === true) return null;
  switch (status.kind) {
    case 'applied':
      return 'security.acl.hardened';
    case 'unsupported':
      return 'security.acl.unsupported';
    case 'failed':
    case 'unavailable':
      return 'security.acl.failed';
    case 'skipped':
      return null;
  }
}
