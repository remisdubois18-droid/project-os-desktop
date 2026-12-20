/**
 * Chiffrement du disque de l'espace sous Windows (D-464, constat DON-02 de l'audit du 18/12/2026) : le mot de passe de
 * l'espace chiffre la base, pas les fichiers (D-368) ; ceux-ci ne sont protégés d'un vol du PC que si Windows chiffre le
 * disque (BitLocker ou « chiffrement de l'appareil »). On le demande à Windows **sans droits d'administrateur**, par la
 * propriété du Shell `System.Volume.BitLockerProtection` (celle qu'affiche l'Explorateur), lue par PowerShell au plus une
 * fois toutes les 10 minutes par lettre de volume (une lecture sans réponse est retentée), sans bloquer la partie locale.
 *
 * La propriété n'est pas documentée par Microsoft. Valeurs retenues (relevé empirique connu, **hypothèse à vérifier à la
 * recette Windows**) : 1 activé, 3 chiffrement en cours, 6 activé et verrouillé → chiffré ; 2 désactivé, 4 déchiffrement en
 * cours, 5 suspendu (clé laissée en clair sur le disque), 8 en attente d'activation (clé en clair), 0 volume qui ne peut
 * pas être chiffré → non chiffré ; vide ou autre valeur → inconnu. Rien n'est affiché quand l'état est inconnu (Linux,
 * chemin réseau, PowerShell indisponible) : l'avertissement ne paraît que sur un « non chiffré » dit par Windows.
 */
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { volumeDriveLetter } from './acl';

export type DiskEncryptionState = 'encrypted' | 'not-encrypted' | 'unknown';

export interface DiskEncryption {
  state: DiskEncryptionState;
  /** Lettre du volume (`C:`), ou `null` (chemin réseau, autre système). */
  volume: string | null;
}

/** Traduction de la valeur lue (texte rendu par PowerShell) ; pure, essayée sans Windows. */
export function bitLockerState(raw: string): DiskEncryptionState {
  const v = raw.trim();
  if (!/^\d+$/.test(v)) return 'unknown';
  switch (Number(v)) {
    case 1:
    case 3:
    case 6:
      return 'encrypted';
    case 0:
    case 2:
    case 4:
    case 5:
    case 8:
      return 'not-encrypted';
    default:
      return 'unknown';
  }
}

/** Lecteur de la propriété pour une lettre `X:` ; remplaçable par les essais. */
export type BitLockerReader = (volume: string) => Promise<string | null>;

/** Lecture réelle par PowerShell (15 s au plus, fenêtre cachée) ; `null` si elle échoue. La lettre est déjà contrôlée (`X:`). */
export const readBitLockerProperty: BitLockerReader = (volume) =>
  new Promise((done) => {
    if (!/^[A-Z]:$/.test(volume)) return done(null);
    const root = process.env.SystemRoot;
    const exe = root ? join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : 'powershell.exe';
    const command = `(New-Object -ComObject Shell.Application).NameSpace('${volume}\\').Self.ExtendedProperty('System.Volume.BitLockerProtection')`;
    try {
      execFile(exe, ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8', timeout: 15_000, windowsHide: true }, (err, stdout) =>
        done(err ? null : String(stdout ?? '')),
      );
    } catch {
      done(null);
    }
  });

/** Valeur imposée par les essais de bout en bout (module chargé par `PROJECT_OS_E2E_BACKEND_REQUIRE`, sources seulement). */
interface E2eOverride {
  __POS_E2E_DISK_ENCRYPTION__?: DiskEncryption;
}

/** Lectures réelles gardées 10 minutes par volume : un BitLocker activé ou repris en cours de route finit par se voir. */
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; pending: Promise<DiskEncryptionState> }>();

/** Chiffrement du disque qui porte `directory` ; jamais une erreur. */
export async function diskEncryptionOf(directory: string, opts: { platform?: NodeJS.Platform; read?: BitLockerReader; now?: () => number } = {}): Promise<DiskEncryption> {
  const forced = (globalThis as E2eOverride).__POS_E2E_DISK_ENCRYPTION__;
  if (forced) return forced;
  if ((opts.platform ?? process.platform) !== 'win32') return { state: 'unknown', volume: null };
  const volume = volumeDriveLetter(directory);
  if (volume === null) return { state: 'unknown', volume: null };
  const read = opts.read ?? readBitLockerProperty;
  // Le cache ne vaut que pour la lecture réelle : un essai qui fournit son lecteur relit à chaque fois.
  const fresh = (): Promise<DiskEncryptionState> => read(volume).then((raw) => (raw === null ? 'unknown' : bitLockerState(raw)), () => 'unknown');
  if (opts.read) return { state: await fresh(), volume };
  const now = (opts.now ?? Date.now)();
  let entry = cache.get(volume);
  if (!entry || now - entry.at > CACHE_MS) {
    entry = { at: now, pending: fresh() };
    cache.set(volume, entry);
  }
  const state = await entry.pending;
  // Une lecture qui n'a rien donné (PowerShell lent au premier lancement, refus) est retentée à l'appel suivant.
  if (state === 'unknown' && cache.get(volume) === entry) cache.delete(volume);
  return { state, volume };
}

/**
 * Chiffrement des disques qui portent les fichiers de l'espace : son dossier et, s'il est réglé sur ce poste, le dossier
 * des documents (il peut être sur un autre disque). Rend le premier disque « non chiffré » trouvé ; sinon « chiffré » si
 * tous le sont ; sinon « inconnu ».
 */
export async function workspaceDiskEncryption(
  directories: readonly string[],
  opts: { platform?: NodeJS.Platform; read?: BitLockerReader } = {},
): Promise<DiskEncryption> {
  const all = await Promise.all(directories.map((d) => diskEncryptionOf(d, opts)));
  const bad = all.find((d) => d.state === 'not-encrypted');
  if (bad) return bad;
  if (all.length > 0 && all.every((d) => d.state === 'encrypted')) return all[0]!;
  return { state: 'unknown', volume: null };
}
