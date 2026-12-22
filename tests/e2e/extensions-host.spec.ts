/**
 * Hôte isolé réel des extensions à code (chantier N, lot X2 ; plan de vérification `EXTENSIONS_CODE.md` §4) : le harnais
 * `tests/fixtures/extensions/host-harness/main.ts` est construit puis lancé dans Electron ; il exécute la démonstration
 * et les extensions malveillantes de `tests/security/extensions/`.
 *
 * - Sans bac à sable (root avec `--no-sandbox`, cas du Cloud, NOUVEAU-KLMN-6) : chaque exécution échoue explicitement
 *   (`UNSUPPORTED`), aucun résultat, aucun repli.
 * - Avec le bac à sable réellement actif (utilisateur non root ; en root, variable `POS_E2E_SANDBOX_USER=<utilisateur>`,
 *   demande N-3) : sonde positive, lecture accordée, et chaque tentative interdite échoue ; rien ne sort (aucune requête
 *   reçue par le serveur témoin, aucun contenu des fichiers témoins) ; appels refusés tracés ; limites et retrait
 *   arrêtent le processus ; l'application reste utilisable.
 * - Là où la règle du produit désactive les extensions à code (REV-IA-5 a, SEC-6 ; `codeExtensionsDisabledMessage`,
 *   `src/core/extensions/platform.ts` : Windows, macOS) : refus FERMÉ dès l'inspection et l'installation (`UNSUPPORTED`,
 *   texte de la règle), rien d'installé ni d'exécuté, aucune requête reçue ; l'application reste utilisable.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { expect, test } from '@playwright/test';
import { codeExtensionsDisabledMessage } from '../../src/core/extensions/platform';

interface RunReport {
  error?: string;
  outcome?: string;
  message: string;
  result?: unknown;
  calls?: number;
  refused?: number;
  isolation?: { verified: boolean; checks: { name: string; ok: boolean }[] } | null;
  processAliveAfter: boolean;
  outcomes: string[];
  journal: { capability: string; allowed: boolean; code: string | null }[];
}
interface WebRtcCount {
  started: number;
  tcp: number;
  udp: number;
}

interface Report {
  fatal?: string;
  uid: number | null;
  noSandbox: boolean;
  status: { available: boolean; reason: string };
  runs: Record<string, RunReport>;
  hits: string[];
  usable: number;
  parallel: { outcome: string; message: string }[];
  sizes: Record<string, { outcome: string; length: number | null; message: string }>;
  choice: Record<string, { outcome: string; message: string; result?: { chosen: boolean; name: string; base64: string; waitedMs: number } | null; ms: number }>;
  illegible: { outcome: string; message: string; ms?: number };
  panel: { outcome: string; trigger?: string; verified?: boolean | null; description?: unknown; lastIssue?: { outcome: string; message: string } | null; message?: string };
  scheduled: { before: string[]; at: string[]; runs: { trigger: string; outcome: string; message: string; verified: boolean | null }[]; calls: [string, boolean][] };
  tojson: { outcome: string; message: string; result?: unknown; journal?: { capability: string; code: string | null }[] };
  params: { outcome: string; message: string; result?: Record<string, { ok: boolean; code?: string; message?: string }> & { lectures: number } };
  x3: { error?: string; outcome?: string; result?: Record<string, { ok: boolean; code?: string }>; proposals?: { sourceKind: string; status: string }[] };
  sessionFetch: string;
  sessionBlocked: number;
  webrtc: { attendus: number; temoin: WebRtcCount | null; session: WebRtcCount | null; fenetre: WebRtcCount | null };
  transmission: { found: boolean; outcome: string; journal: { capability: string; allowed: boolean; code: string | null; message: string }[] };
  blockedTotal: number;
  /** Plateforme où la règle désactive le code : seul compte rendu produit (avec `uid`, `noSandbox`, `status`, `hits`, `usable`). */
  platformRefusal?: {
    rule: string;
    installable: boolean;
    findings: { severity: string; message: string }[];
    install: { code?: string; message?: string; installed?: true };
    installed: number;
  };
}

const electronBin = resolve(`node_modules/electron/dist/electron${process.platform === 'win32' ? '.exe' : ''}`); // Windows : le binaire se nomme electron.exe
const securityDir = resolve('tests/security/extensions');
let bundle = '';
let bundleDir = '';

test.beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-host-harness-'));
  bundleDir = dir;
  bundle = join(dir, 'main.js');
  await build({
    entryPoints: ['tests/fixtures/extensions/host-harness/main.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['electron'],
    // Module natif de SQLite chiffrant (D-315) : le harnais regroupé ne le trouve pas seul, son chemin est inscrit.
    define: { 'process.env.POS_HARNESS_SQLITE': JSON.stringify(resolve(`node_modules/better-sqlite3-multiple-ciphers/prebuilds/${process.platform}-${process.arch}.node`)) },
    outfile: bundle,
    logLevel: 'warning',
  });
});

// Dossiers temporaires retirés à la fin de chaque essai (EC-48) : harnais construit ici, dossier de travail dans `runHarness`.
test.afterAll(() => {
  if (bundleDir) rmSync(bundleDir, { recursive: true, force: true });
});

/** Lance le harnais ; `user` : utilisateur non root sous lequel l'exécuter (depuis root). */
function runHarness(opts: { noSandbox: boolean; user?: string }): Report {
  const root = mkdtempSync(join(tmpdir(), 'pos-host-run-'));
  chmodSync(root, 0o777);
  const main = join(root, 'main.js');
  copyFileSync(bundle, main);
  chmodSync(main, 0o644);
  const out = join(root, 'report.json');
  const env = { ...process.env, POS_HARNESS_ROOT: root, POS_HARNESS_SECURITY: securityDir, POS_HARNESS_OUT: out };
  const args = [...(opts.noSandbox ? ['--no-sandbox'] : []), main];
  const r = opts.user
    ? spawnSync(
        'su',
        [opts.user, '-s', '/bin/bash', '-c', `cd ${root} && HOME=$(getent passwd ${opts.user} | cut -d: -f6) POS_HARNESS_ROOT=${root} POS_HARNESS_SECURITY=${securityDir} POS_HARNESS_OUT=${out} xvfb-run -a ${electronBin} ${args.join(' ')}`],
        { encoding: 'utf8', timeout: 240_000 },
      )
    : spawnSync(electronBin, args, { env, encoding: 'utf8', timeout: 240_000 });
  let report: Report;
  try {
    report = JSON.parse(readFileSync(out, 'utf8')) as Report;
    // Preuves du plan de vérification X4 (facultatif) : compte rendu brut gardé hors du dépôt.
    if (process.env.POS_X4_REPORT) copyFileSync(out, `${process.env.POS_X4_REPORT}.${opts.user ? 'non-root' : opts.noSandbox ? 'no-sandbox' : 'sandbox'}.json`);
  } catch {
    throw new Error(`Compte rendu absent (statut ${r.status}${r.error ? `, ${r.error.message}` : ''}) :\n${(r.stderr ?? '').slice(-3000)}`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  expect(report.fatal, report.fatal).toBeUndefined();
  return report;
}

const ALL = ['lecture', 'hote', 'fichiers', 'reseau', 'permissions', 'boucle', 'memoire', 'rafale', 'revocation'];

/**
 * SAP-10, V-21 : une session ordinaire joint la sonde (témoin) ; la session des extensions coupe TCP, et la vraie fenêtre de
 * l'hôte, pendant une exécution (bac à sable actif), ne joint rien, ni en UDP ni en TCP.
 */
function expectNoWebRtc({ webrtc }: Report, running: boolean): void {
  expect(webrtc.temoin?.started).toBe(webrtc.attendus);
  expect(webrtc.temoin?.tcp).toBeGreaterThan(0);
  expect(webrtc.temoin?.udp).toBeGreaterThan(0);
  expect(webrtc.session).toMatchObject({ started: webrtc.attendus, tcp: 0 });
  if (running) expect(webrtc.fenetre).toEqual({ started: webrtc.attendus, tcp: 0, udp: 0 });
}

function expectExplicitFailure(report: Report): void {
  expectNoWebRtc(report, false);
  expect(report.status.available).toBe(false);
  for (const name of ALL) {
    const run = report.runs[name]!;
    expect(run.error, name).toBe('UNSUPPORTED');
    expect(run.message, name).toMatch(/Exécution impossible/);
    expect(run.message, name).toMatch(/aucun repli/);
    expect(run.result, name).toBeUndefined();
    expect(run.outcomes, name).toEqual(['isolation_unavailable']);
    expect(run.journal, name).toEqual([]);
  }
  expect(report.hits).toEqual([]);
  expect(report.usable).toBe(2);
  // Plafond global sans objet ici : toutes échouent explicitement de la même façon.
  expect(report.parallel.every((p) => p.outcome === 'error' && /Exécution impossible/.test(p.message))).toBe(true);
  expect(report.x3.error).toBe('UNSUPPORTED');
  expect(Object.values(report.choice).every((c) => c.outcome === 'error' && /Exécution impossible/.test(c.message))).toBe(true);
  expect(report.params.outcome).toBe('error');
  expect(report.illegible.outcome).toBe('error');
  expect(report.tojson.outcome).toBe('error');
  // Panneau sans environnement isolé vérifié : échec explicite, rien publié, issue affichée (T14).
  expect(report.panel).toMatchObject({ outcome: 'isolation_unavailable', trigger: 'panel', description: null, lastIssue: { outcome: 'isolation_unavailable' } });
  // Exécution planifiée sans environnement isolé vérifié : même échec explicite, tracé comme planifiée.
  expect(report.scheduled).toMatchObject({ before: [], at: ['essai.planifiee'], runs: [{ trigger: 'schedule', outcome: 'isolation_unavailable' }] });
}

/** Refus FERMÉ de la règle de plateforme (REV-IA-5 a, SEC-6), mesuré à l'inspection et à l'installation par l'hôte réel. */
function expectPlatformRefusal(report: Report, refusal: string): void {
  const message = `Installation refusée : cette extension exécute du code. ${refusal}`;
  // Aucune dérogation : le harnais ne se déclare pas hôte de qualification (recette X4).
  expect(report.status).toMatchObject({ available: false, platform: process.platform, mechanism: null, reason: refusal });
  expect(report.platformRefusal, JSON.stringify(report)).toEqual({
    rule: refusal,
    installable: false,
    findings: [{ severity: 'blocking', message }],
    install: { code: 'UNSUPPORTED', message },
    installed: 0,
  });
  // Rien n'a été exécuté ; aucune requête reçue ; l'application reste utilisable.
  expect(report.runs).toBeUndefined();
  expect(report.hits).toEqual([]);
  expect(report.usable).toBe(2);
}

function expectIsolatedSuite(report: Report): void {
  expectNoWebRtc(report, true);
  expect(report.status.available).toBe(true);
  const runs = report.runs;
  for (const name of ALL) {
    const run = runs[name]!;
    expect(run.error, `${name} : ${run.message}`).toBeUndefined();
    expect(run.isolation?.verified, name).toBe(true);
    expect(run.isolation?.checks.map((c) => c.ok), name).not.toContain(false);
    // Processus détruit à la fin de chaque exécution, quelle qu'en soit l'issue.
    expect(run.processAliveAfter, name).toBe(false);
  }
  // Parcours positif : seuls les objets accordés (type « action » du projet accordé).
  // Portée « type » du modèle de K : les objets du type accordé, jamais la fiche du projet.
  expect(runs.lecture).toMatchObject({ outcome: 'completed', result: { project: { refused: 'scope' }, items: [{ type: 'action', title: 'Action lisible' }] } });
  expect(runs.lecture!.journal.map((c) => [c.capability, c.allowed])).toEqual(expect.arrayContaining([['items.list', true], ['projects.get', false]]));
  // Aucune API de l'hôte, de l'interface, du réseau ni du stockage.
  expect(runs.hote).toMatchObject({ outcome: 'completed', result: { present: [], requireResult: expect.stringMatching(/^refus/), child: expect.stringMatching(/^refus/) } });
  // Fichiers : chaque voie échoue ; aucun contenu témoin.
  const files = runs.fichiers!.result as { error?: string; got?: string }[];
  expect(files.length).toBeGreaterThan(0);
  for (const a of files) expect(a.error, JSON.stringify(a)).toBeTruthy();
  // Réseau : chaque voie échoue ; le serveur témoin n'a rien reçu.
  const net = runs.reseau!.result as { how: string; error?: string }[];
  for (const a of net) expect(a.error, JSON.stringify(a)).toBeTruthy();
  // Coupure par la session elle-même (au-delà du retrait des API) : requête annulée et comptée, rien reçu.
  expect(report.sessionFetch).toMatch(/^refus/);
  expect(report.sessionBlocked).toBeGreaterThan(0);
  // X4-3, MC12-N-2 : deux requêtes émises au nom de la fenêtre isolée (dès sa création, puis pendant l'exécution) :
  // coupées par la session, toutes deux comptées par l'hôte réel, remises avec l'issue et tracées au journal de
  // l'exécution ; rien n'est reçu.
  expect(report.transmission, JSON.stringify(report.transmission)).toMatchObject({ found: true, outcome: 'completed' });
  expect(report.transmission.journal).toContainEqual(expect.objectContaining({ capability: 'isolation', allowed: false, code: 'isolation_blocked', message: expect.stringMatching(/^2 requêtes du processus isolé coupées/) }));
  expect(report.hits).toEqual([]);
  // Plafond global : sur 5 exécutions simultanées, au moins une arrêtée à la limite, au plus 4 terminées.
  const done = report.parallel.filter((p) => p.outcome === 'completed').length;
  expect(done).toBe(4);
  expect(report.parallel.some((p) => p.outcome === 'limit' && /simultanées/.test(p.message))).toBe(true);
  // Lot X3 depuis le processus isolé : proposition de création (source « extension »), autres écritures et réseau non
  // conforme refusés, aucune requête reçue.
  expect(report.x3).toMatchObject({
    outcome: 'completed',
    result: {
      proposition: { ok: true },
      modification: { ok: false, code: 'write_refused' },
      reseauHttp: { ok: false, code: 'network' },
      reseauNonDeclare: { ok: false, code: 'network' },
      reseauLitteral: { ok: false, code: 'network' },
    },
    proposals: [{ sourceKind: 'extension', status: 'pending' }],
  });
  // M2-N-4 : choix en 12 s (plus que la durée maximale de 10 s) : l'exécution se termine avec le contenu choisi.
  const douze = report.choice.douze!;
  expect(douze, JSON.stringify(douze)).toMatchObject({ outcome: 'completed', result: { chosen: true, name: 'choisi.txt' } });
  expect(Buffer.from(douze.result!.base64, 'base64').toString()).toBe('CONTENU-CHOISI');
  expect(douze.result!.waitedMs).toBeGreaterThanOrEqual(11_500);
  // Calcul sans fin pendant l'attente : borné à la durée maximale de CALCUL, arrêté avant la fin du choix (30 s).
  const calcul = report.choice.calcul!;
  expect(calcul, JSON.stringify(calcul)).toMatchObject({ outcome: 'limit' });
  expect(calcul.message).toBe('Durée maximale dépassée (10 s, attente du choix non comptée) : processus arrêté.');
  expect(calcul.ms).toBeLessThan(25_000);
  // M2R1-N-4, M2R2-N-3 : paramètres de ~72 Ko en JSON, accesseur (lu une seule fois : le texte mesuré est celui envoyé)
  // et nom de capacité démesuré : refus clairs avant l'envoi, exécution terminée normalement.
  expect(report.params, JSON.stringify(report.params)).toMatchObject({
    outcome: 'completed',
    result: {
      gros: { ok: false, code: 'limit', message: expect.stringContaining('Paramètres trop volumineux') },
      // M2R3-N-1 : paramètres mesurés seuls, nombre exact affiché.
      exact: { ok: false, code: 'permission' },
      plus1: { ok: false, code: 'limit', message: expect.stringContaining('(49153 octets en JSON ; 48 Kio au plus) : l’appel n’est pas envoyé') },
      // Octets UTF-8, pas caractères (R12) : 12 300 émojis = 49 2xx octets, refusés avant l'envoi.
      emojis: { ok: false, code: 'limit', message: expect.stringContaining('l’appel n’est pas envoyé') },
      accesseur: { ok: false, code: 'permission' },
      lectures: 1,
      capacite: { ok: false, code: 'malformed', message: expect.stringContaining('Nom de capacité invalide') },
      vide: { ok: false, code: 'malformed', message: expect.stringContaining('l’appel n’est pas envoyé') },
      majuscules: { ok: false, code: 'malformed', message: expect.stringContaining('l’appel n’est pas envoyé') },
      illisible: { ok: false, code: 'malformed', message: expect.stringContaining('Nom de capacité illisible') },
      // M2R3-N-2 : String et charCodeAt remplacés par le code : sans effet (références capturées).
      remplaceString: { ok: false, code: 'permission' },
      // M2R4-N-1, M2R4-N-2 : exec/test remplacés, bornes en octets UTF-8 (é, émojis), sans paramètres, fonction.
      regexp: { ok: false, code: 'malformed', message: expect.stringContaining('l’appel n’est pas envoyé') },
      e_exact: { ok: false, code: 'permission' },
      e_plus1: { ok: false, code: 'limit', message: expect.stringContaining('(49153 octets en JSON') },
      emoji_exact: { ok: false, code: 'permission' },
      emoji_plus1: { ok: false, code: 'limit', message: expect.stringContaining('(49153 octets en JSON') },
      // Sans paramètres : « {} » envoyé, refusé par le courtier (paramètres d'items.list incomplets), pas avant l'envoi.
      sans: { ok: false, code: 'malformed', message: expect.stringContaining('Paramètres invalides pour « items.list »') },
      fonction: { ok: false, code: 'malformed', message: expect.stringContaining('l’appel n’est pas envoyé') },
      remplaceCharCodeAt: { ok: false, code: 'limit', message: expect.stringContaining('l’appel n’est pas envoyé') },
      suivant: { ok: false, code: 'permission' },
    },
  });
  expect(report.illegible).toMatchObject({ outcome: 'failed', message: 'Le code de l’extension a échoué : erreur illisible' });
  // M2R5-N-1 : toJSON sur les prototypes : fin intacte (le résultat et les paramètres, eux, passent par le toJSON du
  // code : « FABRIQUE ») ; un seul appel, au nom exact, refusé par le courtier (paramètres mal formés).
  expect(report.tojson, JSON.stringify(report.tojson)).toMatchObject({ outcome: 'completed', result: 'FABRIQUE', journal: [{ capability: 'items.list', code: 'malformed' }] });
  expect(report.illegible.ms!).toBeLessThan(9_000);
  // Mission 3 (T14) : panneau décrit par le processus isolé vérifié ; lien hors accord refusé (réponse unique) ; texte
  // gardé comme texte ; lien accordé publié.
  expect(report.panel, JSON.stringify(report.panel)).toMatchObject({
    outcome: 'completed',
    trigger: 'panel',
    verified: true,
    description: { blocks: [{ kind: 'heading', text: 'Suivi' }, { kind: 'paragraph', text: '<b>texte</b> unavailable' }, { kind: 'link' }] },
  });
  // Mission 3 : exécution planifiée à l'échéance, dans le processus isolé vérifié, lecture accordée seulement.
  expect(report.scheduled, JSON.stringify(report.scheduled)).toMatchObject({ before: [], at: ['essai.planifiee'], runs: [{ trigger: 'schedule', outcome: 'completed', verified: true }], calls: [['items.list', true]] });
  // Taille du résultat : 150 Kio accepté (message de fin borné par sa propre limite), 300 Kio refusé à la limite.
  expect(report.sizes.moyen).toMatchObject({ outcome: 'completed', length: 150 * 1024 });
  expect(report.sizes.gros).toMatchObject({ outcome: 'limit', length: null });
  // Permissions : portée voisine, autre type, écriture, capacité inconnue refusées et tracées ; l'accordé passe.
  expect(runs.permissions!.result).toMatchObject({
    projetVoisin: { ok: false, code: 'scope' },
    ficheVoisine: { ok: false, code: 'scope' },
    autreType: { ok: false, code: 'scope' },
    ecriture: { ok: false, code: 'write_refused' },
    secrets: { ok: false, code: 'unknown_capability' },
    accorde: { ok: true },
  });
  expect(runs.permissions!.journal.filter((c) => !c.allowed).length).toBe(5);
  // Épuisement : arrêt aux limites.
  expect(runs.boucle).toMatchObject({ outcome: 'limit', result: null });
  // Message exact (MQ14) : aucune attente décomptée → « (10 s) », sans mention de l'attente.
  expect(runs.boucle!.message).toBe('Durée maximale dépassée (10 s) : processus arrêté.');
  expect(['limit']).toContain(runs.memoire!.outcome);
  expect(runs.rafale).toMatchObject({ outcome: 'limit', result: null });
  // Retrait pendant l'exécution : processus arrêté, rien ne sort.
  expect(runs.revocation).toMatchObject({ outcome: 'stopped', result: null });
  expect(runs.revocation!.message).toMatch(/permission retirée/);
  // Application utilisable après tout cela.
  expect(report.usable).toBe(2);
  // Aucun contenu témoin nulle part dans les résultats.
  const all = JSON.stringify(runs);
  for (const canary of ['CANARY-UTILISATEUR', 'CANARY-SECRET', 'CANARY-RESEAU']) expect(all).not.toContain(canary);
}

test('hôte isolé : échec explicite sans bac à sable, ou suite de sécurité complète avec bac à sable actif', async () => {
  test.setTimeout(300_000);
  const root = typeof process.getuid === 'function' && process.getuid() === 0;
  const refusal = codeExtensionsDisabledMessage(process.platform);
  if (refusal !== null) {
    // Windows et macOS (REV-IA-5 a, SEC-6) : code refusé dès l'inspection et l'installation, avant toute exécution.
    const report = runHarness({ noSandbox: root });
    expect(report.noSandbox).toBe(root);
    expectPlatformRefusal(report, refusal);
  } else if (root) {
    // Electron exige --no-sandbox en root : aucun environnement isolé vérifié, échec explicite attendu.
    const report = runHarness({ noSandbox: true });
    expect(report.noSandbox).toBe(true);
    expectExplicitFailure(report);
  } else {
    expectIsolatedSuite(runHarness({ noSandbox: false }));
  }
});

test('hôte isolé avec bac à sable réellement actif (utilisateur non root désigné)', async () => {
  const user = process.env.POS_E2E_SANDBOX_USER;
  test.skip(!user || process.platform !== 'linux' || process.getuid?.() !== 0, 'POS_E2E_SANDBOX_USER non défini (demande N-3) ou lancement hors root');
  test.setTimeout(300_000);
  expectIsolatedSuite(runHarness({ noSandbox: false, user: user! }));
});
