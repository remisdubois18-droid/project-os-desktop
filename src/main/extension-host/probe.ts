/**
 * Sonde de l'isolation par le système (ADR-N1 de la fiche du chantier N) : contrôles faits sur le processus de rendu
 * créé pour une exécution, AVANT l'envoi du code. Une seule vérification négative ou impossible = non vérifié : le
 * processus est détruit et l'exécution échoue explicitement. Aucune de ces vérifications ne repose sur le modèle de
 * permissions de Node.
 *
 * - Linux : bac à sable Chromium actif = filtre seccomp-bpf (`Seccomp: 2`), `NoNewPrivs: 1`, espace de noms PID propre
 *   (`NSpid` imbriqué) et espace de noms réseau distinct de celui du processus principal (`/proc/<pid>/ns/net`).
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
      'Windows : l’isolation des extensions à code n’est pas encore vérifiée par la recette Windows (lot X4) ; leur exécution n’y est pas activée. Les extensions de contenu restent utilisables.',
  },
  darwin: { active: false, reason: 'macOS : l’isolation des extensions à code n’est pas vérifiée ; leur exécution n’y est pas activée.' },
};

export interface ProbeEnv {
  platform: string;
  /** Vrai si l'application a été lancée avec `--no-sandbox`. */
  noSandboxSwitch: boolean;
  /** Identifiant d'utilisateur du processus principal (`undefined` hors POSIX). */
  uid: number | undefined;
}

/** Disponibilité avant toute création de processus. */
export function platformStatus(env: ProbeEnv): IsolationStatus {
  const activation = PLATFORM_ACTIVATION[env.platform] ?? { active: false, reason: `Plateforme « ${env.platform} » : isolation non vérifiée ; exécution non activée.` };
  const unavailable = (reason: string): IsolationStatus => ({ available: false, platform: env.platform, mechanism: null, reason });
  if (!activation.active) return unavailable(activation.reason);
  if (env.noSandboxSwitch) {
    return unavailable(
      'le bac à sable de Chromium est désactivé pour cette application (option --no-sandbox) : aucun environnement isolé vérifié n’existe, le code de l’extension n’est pas exécuté, aucun repli.',
    );
  }
  if (env.platform === 'linux' && env.uid === 0) {
    return unavailable('l’application s’exécute en administrateur (root) : Chromium ne peut pas y isoler un processus ; le code de l’extension n’est pas exécuté, aucun repli.');
  }
  return { available: true, platform: env.platform, mechanism: MECHANISM, reason: activation.reason };
}

const check = (name: string, ok: boolean, detail: string): IsolationCheck => ({ name, ok, detail });

/** Champs de `/proc/<pid>/status` utiles à la sonde. */
export function parseProcStatus(text: string): { seccomp: string | null; noNewPrivs: string | null; nspid: string[] } {
  const field = (name: string) => new RegExp(`^${name}:\\s*(.*)$`, 'm').exec(text)?.[1]?.trim() ?? null;
  return { seccomp: field('Seccomp'), noNewPrivs: field('NoNewPrivs'), nspid: (field('NSpid') ?? '').split(/\s+/).filter(Boolean) };
}

/** Contrôles propres à Linux, lus dans `/proc` (lecture seule). `read` et `link` sont injectables pour les tests. */
export function linuxChecks(
  pid: number,
  io: { read: (path: string) => string; link: (path: string) => string } = { read: (p) => readFileSync(p, 'utf8'), link: (p) => readlinkSync(p) },
): IsolationCheck[] {
  let status: ReturnType<typeof parseProcStatus>;
  try {
    status = parseProcStatus(io.read(`/proc/${pid}/status`));
  } catch (e) {
    return [check('État du processus lisible', false, `/proc/${pid}/status illisible : ${(e as Error).message}`)];
  }
  const out = [
    check('Filtre seccomp-bpf actif', status.seccomp === '2', `Seccomp: ${status.seccomp ?? 'absent'} (2 attendu)`),
    check('Aucune élévation de privilèges (no_new_privs)', status.noNewPrivs === '1', `NoNewPrivs: ${status.noNewPrivs ?? 'absent'} (1 attendu)`),
    check('Espace de noms PID propre', status.nspid.length >= 2, `NSpid: ${status.nspid.join(' ') || 'absent'} (au moins deux niveaux attendus)`),
  ];
  try {
    const mine = io.link('/proc/self/ns/net');
    const theirs = io.link(`/proc/${pid}/ns/net`);
    out.push(check('Espace de noms réseau distinct (aucune socket vers l’extérieur)', mine !== theirs, `processus isolé ${theirs}, processus principal ${mine}`));
  } catch (e) {
    out.push(check('Espace de noms réseau distinct (aucune socket vers l’extérieur)', false, `non lisible : ${(e as Error).message}`));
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
