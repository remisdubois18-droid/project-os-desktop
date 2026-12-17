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
 * le marqueur (lié au chemin et au SID) saute le rattrapage tant que le dossier n'a pas bougé. Version
 * courante `v: 2`, posée **seulement** quand la DACL a été relue après la pose (relecture décrite plus bas) et
 * trouvée conforme (`isHardenedDacl`). `v: 1` veut dire « pose faite, DACL non relue » : posé par une version qui
 * ne relisait pas la DACL, ou aujourd'hui quand la relecture a été impossible. Un marqueur `v: 1` déclenche
 * **une** relecture au passage suivant (un `icacls /save`, sans propagation) : DACL conforme → marqueur `v: 2`,
 * rien d'autre ; sinon, ou relecture impossible → durcissement complet. Il n'est **jamais exporté** (hors
 * `files/`, voir la liste des entrées d'archive) : une `.posbackup`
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
 * principaux nommés) ou héritage converti en explicite — et le résultat ne doit pas en dépendre. Recette
 * hébergée du 2026-10-16 (run 38888241556, sonde des essais) : sur ce poste, un dossier neuf créé par Node porte
 * déjà des ACE **explicites** SY, BA et compte courant, sans ACE héritée — compatible avec la première hypothèse ;
 * le mécanisme de cette création n'est pas établi. La DACL est donc relue (`icacls /save`, SDDL, indépendante de
 * la langue du poste) : toute attribution à un autre principal que le compte courant et SYSTEM est retirée
 * (`/remove:g`, attributions seulement, propagé par NTFS à la descendance —
 * constaté sous Windows, run 38948936384 : refus des Invités conservé, fichier déjà présent aligné), puis, si un `/remove:g` a été
 * lancé, la DACL est relue une seconde fois (sans retrait, elle n'a pas changé : la première relecture vaut).
 * Tout principal désignable (SID littéral ou alias universel) est retiré **avant** qu'un échec ne soit rendu.
 * Un **refus** explicite (ACE de type `D`) n'ouvre d'accès à personne : celui d'un autre principal n'est ni retiré
 * ni cité (un refus ne peut que restreindre) et survit à la pose, que `/grant:r` ne lui applique pas (constaté sous
 * Windows, recette hébergée du 2026-10-16, run 38948936384 : refus des Invités conservé) ; celui du compte courant ou de
 * SYSTEM, ou de Tout le monde / Utilisateurs authentifiés, rend la DACL non conforme (relecture croisée du 2026-10-16).
 * Le refus du compte courant est **effacé par la pose** (`/inheritance:r` et `/grant:r` en une commande, qui nomme
 * ce compte) — constaté sous Windows sur la SDDL relue par les essais (run 38973630195) : avant
 * `D:AI(D;OICI;RP;;;LA)…(A;OICI;0x1f01ef;;;LA)…`, après `D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;LA)` ; la documentation
 * d'`icacls` n'en dit rien (`SET_ACCESS` de `SetEntriesInAcl` « écarte toute information d'accès existante » du
 * principal : mécanisme supposé). Pour SYSTEM, que la pose nomme aussi, l'effacement est supposé par analogie. La vérification du
 * refus du compte courant ou de SYSTEM vaut donc pour un refus posé **depuis** la pose (relecture d'un marqueur
 * `v: 1`, qui refait alors la pose) ou qui survivrait sur un autre poste.
 * Le compte courant peut être écrit par un alias universel : `SY` quand le
 * processus tourne sous SYSTEM (service du point), `LS`/`NS` sous Service local / réseau.
 * Les principaux retirés sont rendus dans le statut (`removed`) et cités par `aclStatusMessage` ; les appelants
 * les journalisent (`security.acl.hardened` ou `failed` — un échec déjà dit dans le processus est redit quand il
 * s'accompagne d'un nouveau retrait, `aclJournalAction`) ou, pour les réglages du poste, les affichent
 * `[securite]` sur la console (`stationAclNotices`, le poste n'ayant pas de journal). Limite : un retrait fait
 * lors d'une ouverture qui échoue ensuite, ou sur un dossier de point dont l'espace s'est fermé entre-temps,
 * n'est pas journalisé. Un reliquat qui résiste (alias relatif au poste ou au domaine, sans SID connu ici ;
 * refus d'`icacls`) est un **échec dit** (`failed`), pas un durcissement annoncé ; une erreur d'`icacls` pendant
 * un retrait sur un dossier l'est aussi, même quand la racine relue est propre (la descendance n'est pas prouvée) ;
 * si la relecture elle-même est impossible, la pose est rendue `applied` avec `unverified` (aucun échec inventé,
 * aucune conformité affirmée) et le marqueur reste `v: 1`.
 * Le compte courant et SYSTEM ne sont jamais retirés. Coût : un `icacls /save` de plus par pose sur un poste
 * conforme ; un `/remove:g` par principal désignable et une seconde relecture seulement s'il y en a.
 *
 * Messages d'`icacls` : un outil Windows dont la sortie est redirigée l'écrit en général dans la page de codes de
 * sa console (la page OEM du poste : 850 sur un poste français), pas en UTF-8 — hypothèse non encore observée pour
 * `icacls` sous Windows. La sortie est donc lue en octets : UTF-8 valide → telle quelle ; sinon décodée dans la
 * page de la console (relevée une fois par processus par `chcp`, et seulement à ce moment-là) ; page inconnue ou
 * indéterminable → seul le code de retour est cité. Jamais de caractère de remplacement (U+FFFD, « Acc?s ») dans
 * un message destiné à l'utilisateur.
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

/**
 * Statut rendu par le durcissement : jamais d'exception (le confort ne casse jamais l'ouverture). `removed` :
 * principaux étrangers retirés de la DACL (tels que la SDDL les écrit : alias `BA` ou SID), présent seulement
 * quand un retrait a eu lieu. `unverified` : pose acceptée par `icacls` mais DACL finale impossible à relire —
 * la conformité n'est pas établie (dit par `aclStatusMessage`, marqueur laissé en `v: 1`).
 */
export type AclStatus =
  | { kind: 'applied'; repeat?: boolean; removed?: string[]; unverified?: true }
  | { kind: 'skipped' }
  | { kind: 'unsupported'; fileSystem: string | null; repeat?: boolean }
  | { kind: 'unavailable'; reason: string; repeat?: boolean }
  | { kind: 'failed'; reason: string; repeat?: boolean; removed?: string[] };

export type AclResult = AclStatus & { path: string };

/** Dernière ligne utile d'une sortie `icacls`/outil, bornée (accents possibles, texte du poste). */
const tail = (s: string) => s.trim().split(/\r?\n/).filter((l) => l.trim().length > 0).slice(-2).join(' | ').slice(0, 300);

/* ------------------------------------------------------------------ sortie des outils Windows (page de codes) */

/**
 * Moitié haute (octets 0x80 à 0xFF) des pages OEM embarquées, absentes du décodeur WHATWG de Node : 437
 * (États-Unis) et 850 (Europe de l'Ouest — page OEM d'un poste français). Valeurs des tables de correspondance
 * Unicode/Microsoft `CP437.TXT` et `CP850.TXT`. 858 = 850 avec « € » en 0xD5.
 */
const CP437_HIGH = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';
const CP850_HIGH = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';
const OEM_HIGH_HALF: Readonly<Record<number, string>> = {
  437: CP437_HIGH,
  850: CP850_HIGH,
  858: `${CP850_HIGH.slice(0, 0x55)}€${CP850_HIGH.slice(0x56)}`,
};

/** Autres pages de codes Windows connues du décodeur WHATWG de Node (étiquettes de la norme Encoding). */
const WHATWG_CODE_PAGES: Readonly<Record<number, string>> = { 866: 'ibm866', 874: 'windows-874', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5' };

/**
 * Texte d'une sortie d'outil Windows lue en octets : UTF-8 valide (sortie ASCII, poste réglé en UTF-8) rendu tel quel ;
 * sinon décodé dans `codePage` (page de la console de l'outil : OEM du poste, 850 sur un poste français). `null` quand
 * la page est inconnue, indéterminée (`null`) ou que les octets n'y sont pas valides : l'appelant cite alors le code
 * de retour seul — jamais de caractère de remplacement. Limite : un texte OEM qui serait aussi de l'UTF-8 valide (une
 * majuscule accentuée suivie d'une minuscule accentuée en page 850) serait lu en UTF-8. Pure, jamais d'exception.
 */
export function decodeToolOutput(bytes: Uint8Array, codePage: number | null): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    /* pas de l'UTF-8 : page de codes du poste */
  }
  if (codePage === null) return null;
  const high = OEM_HIGH_HALF[codePage];
  if (high !== undefined) {
    let out = '';
    for (const b of bytes) out += b < 0x80 ? String.fromCharCode(b) : high[b - 0x80]!;
    return out;
  }
  const label = codePage >= 1250 && codePage <= 1258 ? `windows-${codePage}` : WHATWG_CODE_PAGES[codePage];
  if (label === undefined) return null;
  try {
    return new TextDecoder(label, { fatal: true }).decode(bytes);
  } catch {
    return null; // octets invalides pour la page, ou décodeur absent du Node embarqué
  }
}

let cachedCodePage: number | null | undefined;

/**
 * Page de codes de la console d'un outil lancé caché, relevée par `chcp` (une fois par processus, et seulement
 * quand une sortie n'est pas de l'UTF-8) : `chcp` lancé comme `icacls` (`windowsHide`, sortie redirigée) reçoit
 * une console neuve du même réglage — en pratique la page OEM du poste. Le nombre est lu en fin de ligne (chiffres
 * ASCII, quelle que soit la langue : « Page de codes active : 850 »). `null` si indéterminable.
 */
function consoleCodePage(): number | null {
  if (cachedCodePage !== undefined) return cachedCodePage;
  if (process.platform !== 'win32') return (cachedCodePage = null);
  try {
    const r = spawnSync(systemTool('chcp.com'), [], { encoding: 'latin1', timeout: 10_000, windowsHide: true });
    const m = r.status === 0 ? /(\d{3,5})\D*$/.exec((r.stdout ?? '').trim()) : null;
    return (cachedCodePage = m ? Number(m[1]) : null);
  } catch {
    return (cachedCodePage = null);
  }
}

/** Sorties d'un outil (octets) en texte lisible, ou `''` quand elles ne peuvent pas être décodées sans perte. */
function toolOutputText(...outputs: (Buffer | string | null | undefined)[]): string {
  const bytes = Buffer.concat(outputs.flatMap((o) => [o == null ? Buffer.alloc(0) : Buffer.isBuffer(o) ? o : Buffer.from(o, 'utf8'), Buffer.from('\n')]));
  return decodeToolOutput(bytes, null) ?? decodeToolOutput(bytes, consoleCodePage()) ?? '';
}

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
 * (`Win32_LogicalDisk`), une fois par lettre de volume. `null` quand indéterminable (UNC, lecteur réseau mappé,
 * PowerShell indisponible) — `icacls` est alors tenté : un partage Windows accepte les DACL, un volume sans ACL
 * échouera lisiblement.
 *
 * Coût (audit du 17/12/2026, G1, hypothèse mesurée par la sonde tests/integration/g1-creation-windows.test.ts) :
 * PowerShell et CIM lancés à froid peuvent prendre plusieurs secondes sur un poste chargé, et la partie locale est un
 * processus neuf à chaque lancement (D-331). Le durcissement ne le demande donc plus avant la pose : seulement quand la pose n'a pas abouti à une DACL conforme (`unhardenedVolumeVerdict`), pour dire « volume sans
 * ACL » au lieu d'un échec. Sur NTFS, quand la pose aboutit (cas courant), aucune PowerShell n'est lancée.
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

/** Type du volume déjà relevé dans ce processus (sans rien lancer) ; `undefined` s'il ne l'a pas encore été. */
function knownVolumeFileSystem(path: string): string | null | undefined {
  if (process.platform !== 'win32') return null;
  const letter = volumeDriveLetter(path);
  if (letter === null) return null;
  return fsCache.has(letter) ? fsCache.get(letter)! : undefined;
}

/**
 * Pose qui n'a pas abouti à une DACL conforme (échec, ou relecture impossible) sur un volume dont le type n'était pas
 * encore connu (`known` à `undefined`) : le type est relevé maintenant par `lookup` ; volume sans ACL (FAT32, exFAT, UDF)
 * → `unsupported`, comme quand le type était connu avant la pose. Sinon `null` : le statut de la pose est gardé. Pure
 * à `lookup` près (essais : tests/unit/acl-ntfs.test.ts).
 */
export function unhardenedVolumeVerdict(
  known: string | null | undefined,
  pose: { status: AclStatus; conform: boolean },
  lookup: () => string | null,
): AclStatus | null {
  if (known !== undefined || (pose.status.kind === 'applied' && pose.conform)) return null;
  const fs = lookup();
  return aclSupportedFileSystem(fs) ? null : { kind: 'unsupported', fileSystem: fs };
}

/** Vrai quand `icacls` peut poser des ACL sur ce type de volume ; `null` (inconnu) : tentative. */
export function aclSupportedFileSystem(fileSystem: string | null): boolean {
  return fileSystem === null || ACL_FILE_SYSTEMS.has(fileSystem.toUpperCase());
}

/* ------------------------------------------------------------------ marqueur */

/**
 * Version du marqueur d'un dossier relu et trouvé conforme. `1` : pose faite, DACL non relue — versions d'avant la
 * recette Windows hébergée du 2026-10-15, ou relecture impossible aujourd'hui ; un tel dossier a pu garder un autre
 * principal (Administrateurs observé) et est relu une fois au passage suivant. `2` : pose, relecture, retrait des
 * principaux étrangers, DACL finale relue et conforme (`isHardenedDacl`) — jamais posé sans cette preuve.
 */
export const ACL_MARKER_VERSION = 2;

interface AclMarker {
  v: 1 | 2;
  directory: string;
  sid: string;
  at: string;
}

/** Marqueur lu à la racine d'un dossier durci (version 1 ou 2) ; `null` absent ou illisible (jamais une erreur). */
export function readAclMarker(directory: string): AclMarker | null {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(directory, ACL_MARKER_FILE), 'utf8'));
    const m = raw as Partial<AclMarker> | null;
    return m && (m.v === 1 || m.v === 2) && typeof m.directory === 'string' && typeof m.sid === 'string' && typeof m.at === 'string' ? (m as AclMarker) : null;
  } catch {
    return null;
  }
}

/**
 * Marqueur posé après une pose réussie (atomique : temporaire puis renommage ; sans effet si impossible) : `v: 2`
 * quand la DACL finale a été relue et trouvée conforme, `v: 1` quand elle n'a pas pu être relue.
 */
function writeAclMarker(directory: string, sid: string, v: AclMarker['v']): void {
  const file = join(directory, ACL_MARKER_FILE);
  const tmp = `${file}.tmp-${process.pid}`;
  try {
    const marker: AclMarker = { v, directory: resolve(directory), sid, at: new Date().toISOString() };
    writeFileSync(tmp, `${JSON.stringify(marker, null, 2)}\n`, 'utf8');
    renameSync(tmp, file);
  } catch {
    // Marqueur non posé : le prochain passage redurcira, rien n'est perdu. Le temporaire (SID et chemin du poste) ne
    // reste pas : il serait emporté par les archives de point et compté comme contenu d'un dossier « vide »
    // (relecture croisée du 2026-10-16).
    try {
      rmSync(tmp, { force: true });
    } catch {
      /* temporaire resté : retiré au prochain passage réussi, qui le réécrit puis le renomme */
    }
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
 * Alias SDDL **universels** (identiques sur tous les postes, norme SDDL — `sddl.h`) → SID et libellé français :
 * de quoi désigner à `icacls` un principal que la SDDL nomme par son alias, et le nommer lisiblement dans les
 * messages. `SY` (SYSTEM) en est absent : il est conservé, jamais retiré. Les alias relatifs au poste ou au
 * domaine (`LA`, `DA`…) n'ont pas de SID fixe : table à part, libellés seulement. Les alias de niveau
 * d'intégrité (`LW`, `ME`, `HI`, `SI`…) n'apparaissent que dans la SACL, jamais dans la DACL : non listés.
 */
const SDDL_UNIVERSAL_ALIASES: Readonly<Record<string, readonly [sid: string, label: string]>> = {
  AA: ['S-1-5-32-579', 'Opérateurs d’assistance de contrôle d’accès'],
  AC: ['S-1-15-2-1', 'Tous les packages d’application'],
  AN: ['S-1-5-7', 'Ouverture de session anonyme'],
  AO: ['S-1-5-32-548', 'Opérateurs de compte'],
  AS: ['S-1-18-1', 'Identité déclarée par une autorité d’authentification'],
  AU: ['S-1-5-11', 'Utilisateurs authentifiés'],
  BA: ['S-1-5-32-544', 'Administrateurs'],
  BG: ['S-1-5-32-546', 'Invités'],
  BO: ['S-1-5-32-551', 'Opérateurs de sauvegarde'],
  BU: ['S-1-5-32-545', 'Utilisateurs'],
  CD: ['S-1-5-32-574', 'Accès DCOM au service de certificats'],
  CG: ['S-1-3-1', 'Groupe créateur'],
  CO: ['S-1-3-0', 'Propriétaire créateur'],
  CY: ['S-1-5-32-569', 'Opérateurs de chiffrement'],
  ED: ['S-1-5-9', 'Contrôleurs de domaine d’entreprise'],
  ER: ['S-1-5-32-573', 'Lecteurs des journaux d’événements'],
  ES: ['S-1-5-32-576', 'Serveurs de points de terminaison RDS'],
  HA: ['S-1-5-32-578', 'Administrateurs Hyper-V'],
  IS: ['S-1-5-32-568', 'IIS_IUSRS'],
  IU: ['S-1-5-4', 'Interactif'],
  LS: ['S-1-5-19', 'Service local'],
  LU: ['S-1-5-32-559', 'Utilisateurs du journal de performances'],
  MS: ['S-1-5-32-577', 'Serveurs de gestion RDS'],
  MU: ['S-1-5-32-558', 'Utilisateurs de l’Analyseur de performances'],
  NO: ['S-1-5-32-556', 'Opérateurs de configuration réseau'],
  NS: ['S-1-5-20', 'Service réseau'],
  NU: ['S-1-5-2', 'Réseau'],
  OW: ['S-1-3-4', 'Droits du propriétaire'],
  PO: ['S-1-5-32-550', 'Opérateurs d’impression'],
  PS: ['S-1-5-10', 'Soi-même (SELF)'],
  PU: ['S-1-5-32-547', 'Utilisateurs avec pouvoir'],
  RA: ['S-1-5-32-575', 'Serveurs d’accès à distance RDS'],
  RC: ['S-1-5-12', 'Code restreint'],
  RD: ['S-1-5-32-555', 'Utilisateurs du Bureau à distance'],
  RE: ['S-1-5-32-552', 'Duplicateurs'],
  RM: ['S-1-5-32-580', 'Utilisateurs de gestion à distance'],
  RU: ['S-1-5-32-554', 'Accès compatible pré-Windows 2000'],
  SO: ['S-1-5-32-549', 'Opérateurs de serveur'],
  SS: ['S-1-18-2', 'Identité déclarée par un service'],
  SU: ['S-1-5-6', 'Service'],
  UD: ['S-1-5-84-0-0-0-0-0', 'Pilotes en mode utilisateur'],
  WD: ['S-1-1-0', 'Tout le monde'],
  WR: ['S-1-5-33', 'Code à écriture restreinte'],
};

/** Libellé d'un SID universel écrit en toutes lettres dans la SDDL (même table, lue par SID). */
const UNIVERSAL_LABEL_BY_SID: ReadonlyMap<string, string> = new Map(Object.values(SDDL_UNIVERSAL_ALIASES).map(([sid, label]) => [sid, label]));

/**
 * Alias SDDL **relatifs** au poste (`LA`, `LG`) ou au domaine (`DA`, `DU`…) : leur SID dépend du poste ou du
 * domaine et n'est pas connu ici — libellés seulement (messages), jamais retirés à l'aveugle.
 */
const SDDL_RELATIVE_LABELS: Readonly<Record<string, string>> = {
  AP: 'Utilisateurs protégés',
  CA: 'Éditeurs de certificats',
  CN: 'Contrôleurs de domaine clonables',
  DA: 'Admins du domaine',
  DC: 'Ordinateurs du domaine',
  DD: 'Contrôleurs de domaine',
  DG: 'Invités du domaine',
  DU: 'Utilisateurs du domaine',
  EA: 'Administrateurs de l’entreprise',
  EK: 'Administrateurs de clés Entreprise',
  KA: 'Administrateurs de clés',
  LA: 'Administrateur local du poste',
  LG: 'Invité local du poste',
  PA: 'Propriétaires créateurs de la stratégie de groupe',
  RO: 'Contrôleurs de domaine d’entreprise en lecture seule',
  RS: 'Serveurs RAS et IAS',
  SA: 'Administrateurs du schéma',
};

/**
 * Nom lisible d'un principal de SDDL pour un message destiné à l'utilisateur : libellé français, alias ou SID
 * entre parenthèses pour le support (« Administrateurs (BA) »). Un SID inconnu reste cité tel quel.
 */
export function trusteeLabel(trustee: string): string {
  const t = trustee.toUpperCase();
  const label = SDDL_UNIVERSAL_ALIASES[t]?.[1] ?? SDDL_RELATIVE_LABELS[t] ?? UNIVERSAL_LABEL_BY_SID.get(t);
  if (label) return `${label} (${trustee})`;
  return isWellFormedSid(trustee) ? `compte ou groupe ${trustee}` : `« ${trustee} »`;
}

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
  return SDDL_UNIVERSAL_ALIASES[trustee.toUpperCase()]?.[0] ?? null;
}

/** Vrai pour SYSTEM, par alias (`SY`) ou par SID. */
const isSystemTrustee = (trustee: string) => trustee.toUpperCase() === 'SY' || trustee === SYSTEM_SID;

/**
 * Vrai si le principal de la SDDL désigne **exactement** ce SID : le SID en toutes lettres, l'alias universel qui
 * le désigne (`LS` = Service local `S-1-5-19`, `NS` = Service réseau `S-1-5-20`…), ou `SY` pour SYSTEM. La SDDL
 * écrit ces comptes par leur alias (`SY` relevé dans toutes les SDDL de la recette hébergée) : un processus lancé
 * sous SYSTEM (compte par défaut du service WinSW du point, `deploy/point/windows/project-os-point.xml`) voit donc
 * le compte courant écrit `SY` (relecture croisée du 2026-10-16 ; déduit et rejoué sur le faux poste des essais,
 * aucun service sous SYSTEM dans la recette Windows).
 */
function designatesSid(trustee: string, sid: string): boolean {
  const u = sid.toUpperCase();
  if (trustee.toUpperCase() === u) return true;
  if (isSystemTrustee(trustee)) return u === SYSTEM_SID;
  return trusteeSid(trustee)?.toUpperCase() === u;
}

/**
 * Vrai si le principal de la SDDL **peut** désigner le compte courant : son SID littéral, l'alias universel de ce SID
 * (`SY` quand le compte courant est SYSTEM, `LS`/`NS` pour Service local / réseau), ou l'alias `LA`/`LG` quand le SID
 * du compte est celui d'un compte de RID 500/501. Pris seul, ce test ne distingue pas l'administrateur local (`LA`)
 * d'un compte de **domaine** de RID 500 : `foreignTrustees` lève l'ambiguïté avec le reste de la DACL.
 */
export function isCurrentUserTrustee(trustee: string, userSid: string): boolean {
  if (designatesSid(trustee, userSid)) return true;
  const u = userSid.toUpperCase();
  const rid = RELATIVE_ACCOUNT_RIDS[trustee.toUpperCase()];
  return rid !== undefined && u.startsWith('S-1-5-21-') && u.endsWith(`-${rid}`);
}

/**
 * Types d'ACE de **refus** d'une DACL en SDDL (`D` ; `OD` objet ; `XD` conditionnel) : ils n'ouvrent d'accès à
 * personne. Tout autre type est tenu pour une attribution (choix prudent : un type inconnu compte comme un accès).
 */
const DENY_ACE_TYPES: ReadonlySet<string> = new Set(['D', 'OD', 'XD']);
const isDenyAce = (entry: DaclEntry) => DENY_ACE_TYPES.has(entry.type.toUpperCase());

/**
 * Prédicat « ce principal est le compte courant » pour une DACL donnée. Windows écrit un même SID toujours de la
 * même façon : si le SID du compte figure **en toutes lettres** dans la DACL, le compte n'est pas celui que
 * désigne `LA`/`LG` (cas d'un compte de domaine de RID 500 sur un poste membre : `LA` y est l'administrateur
 * local, un autre compte) — l'alias est alors étranger. Constaté : un compte local de RID 500 est écrit `LA`
 * (recette hébergée du 2026-10-15). Hypothèse : un compte de domaine de RID 500 est écrit en SID littéral sur
 * un poste membre (non observé, aucun tel compte sur la machine de recette). Un alias **universel** (`SY`, `LS`,
 * `NS`…) désigne un SID fixe : il n'a pas cette ambiguïté.
 */
function currentUserMatcher(entries: readonly DaclEntry[], userSid: string): (trustee: string) => boolean {
  const literal = entries.some((e) => e.trustee.toUpperCase() === userSid.toUpperCase());
  return (trustee) => (literal ? designatesSid(trustee, userSid) : isCurrentUserTrustee(trustee, userSid));
}

/**
 * Principaux **autorisés** de la DACL autres que le compte courant et SYSTEM, dans l'ordre de la SDDL, sans doublon :
 * ce que le durcissement (« accès au compte courant et à SYSTEM, seulement ») ne doit jamais laisser. Une ACE de
 * **refus** n'ouvre d'accès à personne : son principal n'est pas étranger pour autant, et le refus n'est jamais retiré
 * (relecture croisée du 2026-10-16). Un refus ne peut que restreindre : le garder est le choix le plus prudent. Ce
 * qu'il protège réellement : un membre du groupe refusé qui garderait sur la racine une attribution impossible à
 * retirer (alias relatif au domaine, `DA`…) — le refus explicite passe avant l'attribution explicite dans l'ordre
 * canonique. Il ne limite pas, en revanche, l'attribution explicite d'un enfant (les ACE explicites de l'enfant passent
 * avant les refus hérités).
 */
export function foreignTrustees(entries: readonly DaclEntry[], userSid: string): string[] {
  const isUser = currentUserMatcher(entries, userSid);
  const out: string[] = [];
  for (const entry of entries) {
    const { trustee } = entry;
    if (isDenyAce(entry) || isSystemTrustee(trustee) || isUser(trustee)) continue;
    if (!out.includes(trustee)) out.push(trustee);
  }
  return out;
}

/** Ce qui manque à une DACL pour être celle du durcissement ; vide quand elle l'est (`isHardenedDacl`). */
function hardeningGaps(dacl: ParsedDacl, userSid: string, kind: 'dir' | 'file' = 'dir'): string[] {
  const isUser = currentUserMatcher(dacl.entries, userSid);
  const allowed = dacl.entries.filter((e) => e.type === 'A');
  const denied = dacl.entries.filter(isDenyAce);
  return [
    ...(dacl.protected ? [] : ['héritage du dossier parent non bloqué']),
    ...(foreignTrustees(dacl.entries, userSid).length === 0 ? [] : ['accès ouvert à un autre principal']),
    ...grantGap(allowed.filter((e) => isUser(e.trustee)), 'compte courant', kind),
    ...grantGap(allowed.filter((e) => isSystemTrustee(e.trustee)), 'SYSTEM', kind),
    ...(denied.some((e) => isUser(e.trustee)) ? ['refus explicite pour le compte courant'] : []),
    ...(denied.some((e) => isSystemTrustee(e.trustee)) ? ['refus explicite pour SYSTEM'] : []),
    ...(denied.some((e) => EVERYONE_GROUPS.has(e.trustee.toUpperCase())) ? ['refus explicite pour un groupe qui contient le compte courant et SYSTEM (Tout le monde ou Utilisateurs authentifiés)'] : []),
  ];
}

/**
 * Pleins droits exigés du compte courant et de SYSTEM (« pleins droits au compte courant et à SYSTEM ») : une attribution
 * qui vaut sur l'objet lui-même (jamais seulement héritable, `IO`) avec `FA` (FILE_ALL_ACCESS), `GA`, ou un masque qui
 * contient 0x1f01ff. Constaté sous Windows (recette hébergée run 38973630195, SDDL relue par les essais) : la pose écrit
 * `(A;OICI;FA;;;<compte>)` et `(A;OICI;FA;;;SY)` ; `icacls /deny` réduit l'attribution du même droit
 * (`(A;OICI;0x1f01ef;;;LA)` après un refus de WEA) — une attribution réduite n'est donc plus déclarée conforme (la
 * relecture d'un marqueur `v: 1` refait alors la pose, qui rend `FA`).
 */
function grantGap(grants: readonly DaclEntry[], who: string, kind: 'dir' | 'file'): string[] {
  if (grants.length === 0) return [`${who} sans attribution`];
  const full = grants.filter((e) => hasFullAccess(e.rights));
  if (!full.some((e) => !e.flags.toUpperCase().includes('IO'))) return [`${who} sans les pleins droits`];
  // Dossier : les pleins droits doivent aussi passer à ce qui y sera créé (`OI` et `CI`, sur la même ACE ou sur une ACE
  // héritable seulement) — sinon les enfants reçoivent la DACL par défaut du créateur, qui peut inclure les
  // Administrateurs (relecture du 2026-10-16). La pose écrit `(A;OICI;FA;;;…)` (constaté, run 38973630195).
  if (kind === 'dir' && !full.some((e) => /OI/.test(e.flags.toUpperCase()) && /CI/.test(e.flags.toUpperCase()))) return [`${who} sans pleins droits transmis à ce que le dossier contiendra`];
  return [];
}

function hasFullAccess(rights: string): boolean {
  const r = rights.toUpperCase();
  if (r === 'FA' || r === 'GA') return true;
  if (!/^0X[0-9A-F]+$/.test(r)) return false;
  return (Number.parseInt(r.slice(2), 16) & 0x1f01ff) === 0x1f01ff;
}

/**
 * Groupes qui contiennent forcément le compte courant ET SYSTEM : Tout le monde (`WD`, S-1-1-0), Utilisateurs
 * authentifiés (`AU`, S-1-5-11). Un refus pour l'un d'eux prive l'un et l'autre (antivirus, clichés instantanés,
 * service) : DACL non conforme, comme un refus écrit pour eux (relecture du correctif du 2026-10-16).
 */
const EVERYONE_GROUPS = new Set(['WD', 'S-1-1-0', 'AU', 'S-1-5-11']);

/**
 * Vrai si la DACL est celle du durcissement : héritage bloqué, aucun principal étranger autorisé, le compte courant
 * et SYSTEM tous deux autorisés et **aucun refus** explicite pour l'un ou l'autre, ni pour un groupe qui contient
 * forcément les deux (`EVERYONE_GROUPS`) : la DACL n'est alors pas « pleins droits au compte courant et à SYSTEM ».
 * `/grant:r` ne nomme pas ces groupes : leur refus survit à la pose (comme celui des Invités, constaté sous Windows,
 * run 38948936384 ; Tout le monde constaté au run 38973630195). Celui du compte courant ou de SYSTEM, que `/grant:r`
 * nomme, est effacé par la pose (constaté pour le compte courant au run 38973630195, supposé pour SYSTEM, voir
 * l'en-tête) : il n'est vu ici que posé depuis la pose, ou
 * sur un poste où il survivrait. Sert à la relecture unique d'un dossier au marqueur `v: 1` et à la relecture après la
 * pose. Un refus pour un **autre** principal (Invités, Utilisateurs…) n'est ni retiré ni vérifié ici : il n'ouvre
 * d'accès à personne ; un refus pour un groupe qui ne contient que le compte courant (Utilisateurs) n'est pas vérifié.
 */
export function isHardenedDacl(dacl: ParsedDacl, userSid: string, kind: 'dir' | 'file' = 'dir'): boolean {
  return hardeningGaps(dacl, userSid, kind).length === 0;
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

/**
 * Anomalies (genre + chemin) déjà **dites** dans ce processus (`repeat` au passage suivant). Une anomalie est tenue
 * pour dite quand `aclJournalAction` rend son action à journaliser, non quand elle est calculée : un échec relevé
 * pendant une ouverture qui échoue ensuite (avant la journalisation) est redit à l'ouverture suivante (relecture
 * croisée du 2026-10-16).
 */
const seen = new Set<string>();
/** Clé de `seen` de chaque statut d'anomalie rendu par `report` (le même objet revient à `aclJournalAction`). */
const reportKeys = new WeakMap<AclStatus, string>();

function report(path: string, status: AclStatus): AclStatus {
  if (status.kind === 'applied' || status.kind === 'skipped') return status;
  const key = `${status.kind}${resolve(path)}`;
  const out: AclStatus = { ...status, repeat: seen.has(key) };
  reportKeys.set(out, key);
  return out;
}

/**
 * Résultat d'une pose : le statut rendu, et `conform` — DACL finale **relue** et trouvée conforme (`isHardenedDacl`),
 * seule preuve qui autorise le marqueur `v: 2`.
 */
interface Pose {
  status: AclStatus;
  conform: boolean;
}

/**
 * `icacls` « utilisateur courant + SYSTEM seulement » sur un dossier (attributions héritables
 * `(OI)(CI)` : la descendance présente est normalisée par propagation, les enfants futurs héritent)
 * ou un fichier (`F`), puis relecture de la DACL réelle et retrait de tout autre principal. Jamais d'exception.
 */
function runIcacls(path: string, sid: string, dir: boolean): Pose {
  const grant = dir ? `${sid}:(OI)(CI)F` : `${sid}:F`;
  const grantSystem = dir ? `${SYSTEM_SID}:(OI)(CI)F` : `${SYSTEM_SID}:F`;
  // Processus lancé sous SYSTEM (service du point) : le compte courant EST SYSTEM, une seule attribution.
  const grants = sid.toUpperCase() === SYSTEM_SID ? [`*${grantSystem}`] : [`*${grant}`, `*${grantSystem}`];
  const applied = icacls([path, '/inheritance:r', '/grant:r', ...grants]);
  return applied.kind === 'applied' ? retireForeignTrustees(path, sid, dir) : { status: applied, conform: false };
}

/**
 * DACL relue sans principal étranger : `applied` seulement si elle est conforme (`isHardenedDacl` : héritage bloqué,
 * compte courant et SYSTEM attribués, aucun refus pour l'un ou l'autre). Relue mais non conforme : `failed` dit —
 * jamais « droits durcis » annoncés pour une DACL connue non conforme (relecture indépendante du 2026-10-16, acl-suite-2).
 */
function conformOrFailed(dacl: ParsedDacl, sid: string, trace: { removed?: string[] }, kind: 'dir' | 'file'): Pose {
  const gaps = hardeningGaps(dacl, sid, kind);
  if (gaps.length === 0) return { status: { kind: 'applied', ...trace }, conform: true };
  return {
    status: { kind: 'failed', reason: `droits posés mais DACL relue non conforme (${gaps.join(', ')}) — à vérifier dans l’onglet Sécurité des propriétés`, ...trace },
    conform: false,
  };
}

/** Cause `icacls` d'un échec, entre parenthèses ; les raisons propres à `icacls()` le nomment déjà (pas de « icacls : icacls… »). */
const icaclsCause = (toolError: string | null) => (toolError ? (toolError.startsWith('icacls') ? ` (${toolError})` : ` (icacls : ${toolError})`) : '');

/**
 * Relit la DACL posée et retire toute attribution à un autre principal que le compte courant et SYSTEM
 * (voir l'en-tête : `/inheritance:r` + `/grant:r` ne l'assurent pas à eux seuls), puis — si un `/remove:g` a été
 * lancé — relit pour confirmer (sans retrait tenté, la DACL n'a pas changé : la première relecture vaut).
 * `/remove:g` ne retire que les **attributions** du principal : un refus explicite reste (voir `foreignTrustees` ;
 * constaté sous Windows, run 38948936384).
 * Tout principal désignable est retiré, même quand un autre résiste : l'échec éventuel porte sur ce qui reste
 * réellement. Rend `applied` si aucun principal étranger ne reste, avec `unverified` si la DACL finale n'a pas pu
 * être relue (état inconnu : pas d'échec inventé, pas de conformité affirmée) ; `failed` si un principal étranger
 * subsiste, ou — pour un **dossier** — si `icacls` a signalé une erreur pendant un retrait alors que la racine relue
 * est propre (la relecture ne voit que la racine : la propagation à la descendance n'est pas établie). Les principaux
 * retirés sont rendus dans `removed`.
 */
function retireForeignTrustees(path: string, sid: string, dir: boolean): Pose {
  const before = readDacl(path);
  if (!before) return { status: { kind: 'applied', unverified: true }, conform: false };
  const foreign = foreignTrustees(before.entries, sid);
  if (foreign.length === 0) return conformOrFailed(before, sid, {}, dir ? 'dir' : 'file');
  const kept: string[] = [];
  let toolError: string | null = null;
  let attempted = false;
  for (const trustee of foreign) {
    const other = trusteeSid(trustee);
    // Jamais le compte courant ni SYSTEM (une table erronée ne doit pas pouvoir les retirer) ; alias relatif au
    // poste ou au domaine : pas de SID à désigner à icacls — gardé, l'échec sera dit après les autres retraits.
    if (!other || other.toUpperCase() === sid.toUpperCase() || other === SYSTEM_SID) {
      kept.push(trustee);
      continue;
    }
    attempted = true;
    const removal = icacls([path, '/remove:g', `*${other}`]);
    if (removal.kind !== 'applied') {
      kept.push(trustee);
      toolError ??= 'reason' in removal ? removal.reason : removal.kind;
    }
  }
  // Seconde relecture, seulement après un `/remove:g` : elle fait foi. Illisible : on s'en tient aux codes de retour d'icacls.
  const after = attempted ? readDacl(path) : before;
  const left = after ? foreignTrustees(after.entries, sid) : kept;
  const removed = foreign.filter((t) => !left.includes(t));
  const trace = removed.length > 0 ? { removed } : {};
  const cause = icaclsCause(toolError);
  if (left.length === 0) {
    if (!after) return { status: { kind: 'applied', ...trace, unverified: true }, conform: false };
    const verdict = conformOrFailed(after, sid, trace, dir ? 'dir' : 'file');
    // Erreur d'icacls (refus sur un descendant, délai dépassé pendant la propagation…) alors que la racine relue est
    // propre : la descendance n'est pas prouvée. Échec dit, aucun marqueur — le passage suivant refait la pose et la
    // propagation (relecture croisée du 2026-10-16). Un fichier n'a pas de descendance : sa relecture fait foi.
    if (toolError === null || !dir || verdict.status.kind !== 'applied') return verdict;
    return {
      status: {
        kind: 'failed',
        reason: `icacls a signalé une erreur pendant le retrait d’un accès${cause} alors que la DACL relue du dossier n’en garde plus : l’effet sur son contenu n’est pas établi — nouvelle pose au prochain passage, à vérifier dans l’onglet Sécurité des propriétés`,
        ...trace,
      },
      conform: false,
    };
  }
  return {
    status: {
      kind: 'failed',
      reason: `l’accès reste ouvert à ${left.map(trusteeLabel).join(', ')}, en plus du compte courant et de SYSTEM — à retirer à la main dans l’onglet Sécurité des propriétés${cause}`,
      ...trace,
    },
    conform: false,
  };
}

/**
 * Une commande `icacls` (System32, chemin absolu) : statut lisible, jamais d'exception. Sorties lues en octets et
 * décodées dans la page de codes de la console (`toolOutputText`) : la cause citée reste lisible sur un poste
 * français ; indécodable, seul le code de retour est cité.
 */
function icacls(args: string[]): AclStatus {
  try {
    const r = spawnSync(systemTool('icacls.exe'), args, {
      timeout: 60_000,
      windowsHide: true,
    });
    if (r.error) {
      const code = (r.error as { code?: unknown }).code;
      return code === 'ENOENT'
        ? { kind: 'unavailable', reason: 'icacls est introuvable sur ce poste' }
        : { kind: 'failed', reason: `icacls n'a pas pu être lancé : ${r.error.message}` };
    }
    if (r.status !== 0) return { kind: 'failed', reason: tail(toolOutputText(r.stdout, r.stderr)) || `icacls a retourné le code ${String(r.status)}` };
    return { kind: 'applied' };
  } catch (e) {
    return { kind: 'failed', reason: e instanceof Error ? e.message : String(e) };
  }
}

/* ------------------------------------------------------------------ points d'entrée */

/**
 * Durcit un **dossier** existant sous Windows : ACL « compte courant + SYSTEM » sur le dossier et,
 * par propagation NTFS, sur toute la descendance. Racine : héritage retiré, deux attributions explicites, et
 * **toute autre attribution explicite de la racine retirée** après relecture (`/remove`, principaux rendus dans
 * `removed`) ; descendance : ACE héritées remplacées, ACE explicites posées sur un enfant conservées, sous-arbres
 * à héritage coupé ignorés. Sautée quand le marqueur `v: 2` prouve le durcissement au même chemin sous le même
 * compte ; un marqueur `v: 1` fait relire la DACL une fois (conforme : marqueur mis à jour, `skipped` ; sinon
 * durcissement complet). Après une pose, `v: 2` n'est écrit que si la DACL finale a été relue et trouvée conforme ;
 * relecture impossible : `v: 1` (relue au passage suivant). Jamais d'exception, jamais hors Windows.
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
  if (marker && resolve(marker.directory) === resolve(directory) && marker.sid === sid) {
    if (marker.v === ACL_MARKER_VERSION) return { kind: 'skipped' };
    // Marqueur `v: 1` : posé sans relecture de la DACL. Relecture unique (un `icacls /save`, sans propagation) ;
    // conforme → marqueur à jour ; non conforme ou illisible → durcissement complet ci-dessous.
    const dacl = readDacl(directory);
    if (dacl && isHardenedDacl(dacl, sid, 'dir')) {
      writeAclMarker(directory, sid, ACL_MARKER_VERSION);
      return { kind: 'skipped' };
    }
  }
  // Type du volume : seulement s'il est déjà connu ici ; sinon relevé après la pose, si elle n'a pas abouti (G1).
  const known = knownVolumeFileSystem(directory);
  if (known !== undefined && !aclSupportedFileSystem(known)) return report(directory, { kind: 'unsupported', fileSystem: known });
  const pose = runIcacls(directory, sid, true);
  const unsupported = unhardenedVolumeVerdict(known, pose, () => volumeFileSystem(directory));
  if (unsupported) return report(directory, unsupported);
  const { status, conform } = pose;
  // `v: 2` seulement sur preuve relue : une relecture impossible ne consomme pas la revérification (`v: 1`). DACL
  // relue sans étranger mais non conforme (héritage non bloqué, compte ou SYSTEM sans attribution) : aucun marqueur.
  if (status.kind === 'applied' && conform) writeAclMarker(directory, sid, ACL_MARKER_VERSION);
  else if (status.kind === 'applied' && status.unverified) writeAclMarker(directory, sid, 1);
  return report(directory, status);
}

/**
 * Durcit un **fichier** sous Windows (ex. un coffre `.posvault` déclaré hors du dossier des réglages) :
 * ACL « compte courant + SYSTEM », héritage retiré, toute autre attribution explicite retirée après relecture
 * (comme pour un dossier). Idempotent, sans marqueur ; jamais d'exception.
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
  const known = knownVolumeFileSystem(path);
  if (known !== undefined && !aclSupportedFileSystem(known)) return report(path, { kind: 'unsupported', fileSystem: known });
  const pose = runIcacls(path, sid, false);
  return report(path, unhardenedVolumeVerdict(known, pose, () => volumeFileSystem(path)) ?? pose.status);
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

/**
 * Ce que le processus principal dit des résultats de `hardenStationStorage` (le poste n'a pas de journal d'espace) :
 * - `console` : lignes `[securite]` de la console du poste, pour toute anomalie **et** pour toute pose qui a retiré un
 *   accès ou dont la DACL n'a pas pu être relue (chemin cité : le résumé d'une pose ne le contient pas) ;
 * - `warnings` : anomalies (statut autre que `applied`/`skipped`) pour la bannière « Réglages de sécurité du poste à
 *   vérifier » (`vault.status.storageWarnings`). Un retrait réussi n'y figure pas : la pose est conforme.
 */
export function stationAclNotices(results: readonly AclResult[]): { console: string[]; warnings: string[] } {
  const notices = { console: [] as string[], warnings: [] as string[] };
  for (const r of results) {
    if (r.kind === 'skipped') continue;
    const message = aclStatusMessage(r.path, r);
    if (r.kind === 'applied') {
      if ((r.removed?.length ?? 0) > 0 || r.unverified) notices.console.push(`[securite] « ${r.path} » : ${message}`);
      continue;
    }
    notices.warnings.push(message);
    notices.console.push(`[securite] ${message}`);
  }
  return notices;
}

/* ------------------------------------------------------------------ journal et affichage */

/** Mention des principaux retirés (« Accès retiré à : Administrateurs (BA). »), vide s'il n'y en a pas. */
const removedNote = (removed: readonly string[] | undefined) =>
  removed && removed.length > 0 ? ` Accès retiré à : ${removed.map(trusteeLabel).join(', ')}.` : '';

/**
 * Résumé lisible d'un statut, pour le journal de l'espace (`data.summary` de `security.acl.*`) ou le `[securite]`
 * du poste. Les principaux retirés y sont toujours cités ; qu'ils soient vus dépend de l'appelant (journal de
 * l'espace, `aclJournalAction` ; console du poste, `stationAclNotices`). Une pose dont la DACL n'a pas pu être
 * relue n'est pas présentée comme un durcissement établi.
 */
export function aclStatusMessage(path: string, status: AclStatus): string {
  switch (status.kind) {
    case 'applied':
      return status.unverified
        ? `Droits NTFS posés (accès limité au compte courant et à SYSTEM), mais la DACL n’a pas pu être relue pour le confirmer : nouvelle relecture au prochain passage.${removedNote(status.removed)}`
        : `Droits NTFS durcis (accès limité au compte courant et à SYSTEM).${removedNote(status.removed)}`;
    case 'skipped':
      return 'Droits NTFS déjà durcis.';
    case 'unsupported':
      return `Droits NTFS non appliqués sur « ${path} » : le volume n’est pas NTFS${status.fileSystem ? ` (${status.fileSystem})` : ''} — la confidentialité du dossier repose sur son emplacement.`;
    case 'unavailable':
      return `Droits NTFS non appliqués sur « ${path} » : ${status.reason}.`;
    case 'failed':
      return `Le durcissement des droits NTFS de « ${path} » a échoué : ${status.reason}.${removedNote(status.removed)}`;
  }
}

/**
 * Action de journal pour un statut, ou `null` (déjà durci, ou anomalie déjà dite dans ce
 * processus) : `security.acl.*`, même convention que `security.vault.*` (CH-87). Une anomalie déjà dite est
 * journalisée de nouveau quand ce passage a retiré un accès (attribution rajoutée entre deux ouvertures) : le
 * retrait, lui, est neuf. L'appelant journalise l'action rendue : l'anomalie (statut rendu par `hardenDirectory` ou
 * `hardenFile`) est tenue pour dite à cet appel — jamais avant (voir `seen`). Limite : si l'écriture de l'événement
 * échoue ensuite, l'anomalie n'est redite qu'au processus suivant.
 */
export function aclJournalAction(status: AclStatus): 'security.acl.hardened' | 'security.acl.unsupported' | 'security.acl.failed' | null {
  const removedNow = status.kind === 'failed' && (status.removed?.length ?? 0) > 0;
  if ('repeat' in status && status.repeat === true && !removedNow) return null;
  const key = reportKeys.get(status);
  if (key !== undefined) seen.add(key);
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
