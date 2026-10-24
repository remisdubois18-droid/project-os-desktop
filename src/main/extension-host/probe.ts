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
 *   non activée (REV-IA-5 a) ; seule la recette de qualification Windows, distincte du produit, mesure ce processus.
 * - macOS : non activée.
 *
 * Les plateformes admises et le texte des refus ne sont PAS décidés ici : ils viennent de la règle unique
 * `src/core/extensions/platform.ts` (SEC-2d), lue aussi par le backend et l'écran (D-SEC-6, tranche SEC-2g).
 */
import { readFileSync, readlinkSync } from 'node:fs';
import type { IsolationCheck, IsolationReport, IsolationStatus } from '../../core/contracts/api/extensions';
import {
  CODE_EXTENSIONS_DISABLED_PLATFORMS,
  CODE_EXTENSIONS_SUPPORTED_PLATFORMS,
  CODE_QUALIFICATION_PLATFORMS,
  codeExtensionsDisabledMessage,
} from '../../core/extensions/platform';

export const MECHANISM = 'Processus de rendu Chromium en bac à sable, dédié à l’exécution ; Worker sans API réseau ni stockage';

/**
 * Description de la sonde de l'hôte, pour une plateforme où la règle admet le code ET où le plan de vérification
 * (`docs/conception/EXTENSIONS_CODE.md` §4) a été exécuté : Linux vérifié le 2026-09-28 (chantier N, utilisateur non
 * root). Ce n'est pas une liste d'admission : une plateforme admise par la règle sans sonde décrite ici reste fermée.
 */
const HOST_PROBE_REASONS: Readonly<Record<string, string>> = Object.freeze({
  linux: 'Linux : bac à sable Chromium (seccomp-bpf, espaces de noms), vérifié sur le processus avant chaque exécution.',
});

/** Mention de l'hôte ajoutée au texte du refus de la règle (contrat « Exécution impossible : … aucun repli »). */
const HOST_NO_FALLBACK = 'Le code de l’extension n’est pas exécuté, aucun repli.';

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/**
 * Activation pour une plateforme, déduite de la règle unique : refusée par la règle → texte du refus de la règle, à
 * l'identique, suivi de la mention de l'hôte ; admise par la règle mais sans sonde de l'hôte → fermée.
 */
function activationFor(platform: string): { active: boolean; reason: string } {
  const refusal = codeExtensionsDisabledMessage(platform);
  if (refusal !== null) {
    // Plateforme de qualification (recette Windows) : seule exception, déclarée par l’hôte de la recette, jamais le produit.
    const label = typeof platform === 'string' && own(CODE_EXTENSIONS_DISABLED_PLATFORMS, platform) ? CODE_EXTENSIONS_DISABLED_PLATFORMS[platform] : undefined;
    const qualification = label && CODE_QUALIFICATION_PLATFORMS.includes(platform) ? ` Seule la recette ${label} de qualification, distincte du produit, y mesure l’isolation.` : '';
    return { active: false, reason: `${refusal}${qualification} ${HOST_NO_FALLBACK}` };
  }
  const probe = own(HOST_PROBE_REASONS, platform) ? HOST_PROBE_REASONS[platform] : undefined;
  return probe
    ? { active: true, reason: probe }
    : { active: false, reason: `L’hôte n’a aucune sonde de l’isolation pour ce système. ${HOST_NO_FALLBACK}` };
}

/**
 * Plateformes connues de la règle (`src/core/extensions/platform.ts`) et leur activation : plus de liste propre à
 * l'hôte. Toute autre plateforme est refusée par `platformStatus` (règle fermée par défaut).
 */
export const PLATFORM_ACTIVATION: Readonly<Record<string, { active: boolean; reason: string }>> = Object.freeze(
  Object.fromEntries([...CODE_EXTENSIONS_SUPPORTED_PLATFORMS, ...Object.keys(CODE_EXTENSIONS_DISABLED_PLATFORMS)].map((p) => [p, Object.freeze(activationFor(p))])),
);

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
  const activation = activationFor(env.platform);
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
