/**
 * Sonde de l'isolation par le système (ADR-N1 de la fiche du chantier N) : contrôles faits sur le processus de rendu
 * créé pour une exécution, AVANT l'envoi du code. Une seule vérification négative ou impossible = non vérifié : le
 * processus est détruit et l'exécution échoue explicitement. Aucune de ces vérifications ne repose sur le modèle de
 * permissions de Node.
 *
 * - Linux : bac à sable Chromium actif, **comparé au processus principal** = filtre seccomp-bpf (`Seccomp: 2`) avec plus
 *   de filtres que le processus principal (`Seccomp_filters`), `NoNewPrivs: 1`, `NSpid` imbriqué, espaces de noms `pid`,
 *   `user` et `net` distincts de ceux du processus principal, et racine de fichiers différente de celle du processus
 *   principal (`/proc/<pid>/root` : Chromium enferme le processus dans un dossier vide par `chroot`). Mesuré le
 *   2026-09-28 : Chromium ne crée pas d'espace de noms de montage propre (`mnt` identique) ; l'isolation des fichiers
 *   repose sur ce `chroot` et sur seccomp, c'est donc la racine qui est contrôlée. Les options de lancement qui affaiblissent le
 *   bac à sable (`--no-sandbox`, `--disable-seccomp-filter-sandbox`, `--disable-namespace-sandbox`,
 *   `--single-process`…) rendent l'exécution indisponible avant toute création de processus.
 * - Windows : `app.getAppMetrics()` du processus : `sandboxed` et niveau d'intégrité `untrusted` ou `low`. Plateforme
 *   non activée tant que la recette Windows (X4) n'a pas exécuté le plan de vérification.
 * - macOS : non activée.
 */
import { readFileSync, readlinkSync } from 'node:fs';
import type { IsolationCheck, IsolationReport, IsolationStatus } from '../../core/contracts/api/extensions';

export const MECHANISM = 'Processus de rendu Chromium en bac à sable, dédié à l’exécution ; Worker sans API réseau ni stockage';

/**
 * Plateformes où l'exécution est activée. Une plateforme n'est activée qu'après l'exécution du plan de vérification
 * (`docs/conception/EXTENSIONS_CODE.md` §4) sur elle : Linux vérifié le 2026-09-28 (chantier N, utilisateur non root) ;
 * Windows et macOS : non vérifiés.
 */
export const PLATFORM_ACTIVATION: Readonly<Record<string, { active: boolean; reason: string }>> = {
  linux: { active: true, reason: 'Linux : bac à sable Chromium (seccomp-bpf, espaces de noms), vérifié sur le processus avant chaque exécution.' },
  win32: {
    active: false,
    reason:
      'Windows : l’isolation des extensions à code n’est pas encore vérifiée par la recette Windows (lot X4) ; leur exécution n’y est pas activée, le code de l’extension n’est pas exécuté, aucun repli. Les extensions de contenu restent utilisables.',
  },
  darwin: {
    active: false,
    reason: 'macOS : l’isolation des extensions à code n’est pas vérifiée ; leur exécution n’y est pas activée, le code de l’extension n’est pas exécuté, aucun repli.',
  },
};

/** Options de lancement de Chromium qui désactivent ou affaiblissent le bac à sable des processus de rendu. */
export const WEAKENING_SWITCHES = [
  'no-sandbox',
  'disable-seccomp-filter-sandbox',
  'disable-namespace-sandbox',
  'disable-setuid-sandbox',
  'single-process',
  'no-zygote',
  'in-process-gpu',
  'disable-gpu-sandbox',
  'disable-site-isolation-trials',
] as const;

export interface ProbeEnv {
  platform: string;
  /** Vrai si l'application a été lancée avec `--no-sandbox`. */
  noSandboxSwitch: boolean;
  /** Autres options présentes parmi `WEAKENING_SWITCHES`. */
  weakeningSwitches?: string[];
  /** Identifiant d'utilisateur du processus principal (`undefined` hors POSIX). */
  uid: number | undefined;
}

/** Disponibilité avant toute création de processus. */
export function platformStatus(env: ProbeEnv): IsolationStatus {
  const activation = PLATFORM_ACTIVATION[env.platform] ?? { active: false, reason: `Plateforme « ${env.platform} » : isolation non vérifiée ; exécution non activée, aucun repli.` };
  const unavailable = (reason: string): IsolationStatus => ({ available: false, platform: env.platform, mechanism: null, reason });
  if (!activation.active) return unavailable(activation.reason);
  if (env.noSandboxSwitch) {
    return unavailable(
      'le bac à sable de Chromium est désactivé pour cette application (option --no-sandbox) : aucun environnement isolé vérifié n’existe, le code de l’extension n’est pas exécuté, aucun repli.',
    );
  }
  const weakening = (env.weakeningSwitches ?? []).filter((x) => x !== 'no-sandbox');
  if (weakening.length > 0) {
    return unavailable(
      `l’application a été lancée avec une option qui affaiblit le bac à sable de Chromium (${weakening.map((x) => `--${x}`).join(', ')}) : aucun environnement isolé vérifié, le code de l’extension n’est pas exécuté, aucun repli.`,
    );
  }
  if (env.platform === 'linux' && env.uid === 0) {
    return unavailable('l’application s’exécute en administrateur (root) : Chromium ne peut pas y isoler un processus ; le code de l’extension n’est pas exécuté, aucun repli.');
  }
  return { available: true, platform: env.platform, mechanism: MECHANISM, reason: activation.reason };
}

const check = (name: string, ok: boolean, detail: string): IsolationCheck => ({ name, ok, detail });

/** Champs de `/proc/<pid>/status` utiles à la sonde. */
export function parseProcStatus(text: string): { seccomp: string | null; seccompFilters: number | null; noNewPrivs: string | null; nspid: string[] } {
  const field = (name: string) => new RegExp(`^${name}:\\s*(.*)$`, 'm').exec(text)?.[1]?.trim() ?? null;
  const filters = field('Seccomp_filters');
  return {
    seccomp: field('Seccomp'),
    seccompFilters: filters !== null && /^\d+$/.test(filters) ? Number(filters) : null,
    noNewPrivs: field('NoNewPrivs'),
    nspid: (field('NSpid') ?? '').split(/\s+/).filter(Boolean),
  };
}

/** Espaces de noms comparés au processus principal : chacun doit être distinct. */
const NAMESPACES: readonly { ns: string; label: string }[] = [
  { ns: 'pid', label: 'Espace de noms PID distinct' },
  { ns: 'user', label: 'Espace de noms utilisateur distinct' },
  { ns: 'net', label: 'Espace de noms réseau distinct (aucune socket vers l’extérieur)' },
];

/** Contrôles propres à Linux, lus dans `/proc` (lecture seule). `read` et `link` sont injectables pour les tests. */
export function linuxChecks(
  pid: number,
  io: { read: (path: string) => string; link: (path: string) => string } = { read: (p) => readFileSync(p, 'utf8'), link: (p) => readlinkSync(p) },
): IsolationCheck[] {
  let status: ReturnType<typeof parseProcStatus>;
  let self: ReturnType<typeof parseProcStatus>;
  try {
    status = parseProcStatus(io.read(`/proc/${pid}/status`));
    self = parseProcStatus(io.read('/proc/self/status'));
  } catch (e) {
    return [check('État du processus lisible', false, `/proc/${pid}/status illisible : ${(e as Error).message}`)];
  }
  const more = status.seccompFilters !== null && self.seccompFilters !== null && status.seccompFilters > self.seccompFilters;
  const out = [
    check('Filtre seccomp-bpf actif', status.seccomp === '2', `Seccomp: ${status.seccomp ?? 'absent'} (2 attendu)`),
    check(
      'Filtres seccomp propres au processus isolé',
      more,
      `Seccomp_filters : ${status.seccompFilters ?? 'absent'} pour le processus isolé, ${self.seccompFilters ?? 'absent'} pour le processus principal (plus élevé attendu)`,
    ),
    check('Aucune élévation de privilèges (no_new_privs)', status.noNewPrivs === '1', `NoNewPrivs: ${status.noNewPrivs ?? 'absent'} (1 attendu)`),
    check('PID imbriqué', status.nspid.length >= 2, `NSpid: ${status.nspid.join(' ') || 'absent'} (au moins deux niveaux attendus)`),
  ];
  for (const { ns, label } of NAMESPACES) {
    try {
      const mine = io.link(`/proc/self/ns/${ns}`);
      const theirs = io.link(`/proc/${pid}/ns/${ns}`);
      out.push(check(label, mine !== theirs, `processus isolé ${theirs}, processus principal ${mine}`));
    } catch (e) {
      out.push(check(label, false, `non lisible : ${(e as Error).message}`));
    }
  }
  try {
    const mine = io.link('/proc/self/root');
    const theirs = io.link(`/proc/${pid}/root`);
    out.push(check('Racine de fichiers isolée (chroot, aucun fichier du poste)', theirs !== mine && theirs !== '/', `processus isolé ${theirs}, processus principal ${mine}`));
  } catch (e) {
    out.push(check('Racine de fichiers isolée (chroot, aucun fichier du poste)', false, `non lisible : ${(e as Error).message}`));
  }
  return out;
}

/** Contrôles propres à Windows, d'après les mesures d'Electron du processus. */
export function windowsChecks(metric: { sandboxed?: boolean; integrityLevel?: string } | undefined): IsolationCheck[] {
  if (!metric) return [check('Processus mesuré', false, 'processus absent des mesures d’Electron')];
  return [
    check('Processus en bac à sable', metric.sandboxed === true, `sandboxed: ${String(metric.sandboxed)}`),
    check('Niveau d’intégrité bas ou non fiable', metric.integrityLevel === 'untrusted' || metric.integrityLevel === 'low', `integrityLevel: ${metric.integrityLevel ?? 'inconnu'}`),
  ];
}

export function report(platform: string, checks: IsolationCheck[]): IsolationReport {
  return { platform, mechanism: MECHANISM, verified: checks.length > 0 && checks.every((c) => c.ok), checks };
}
