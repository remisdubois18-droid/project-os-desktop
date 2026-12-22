/**
 * Harnais Electron de l'hôte isolé réel (chantier N, lot X2) : processus principal de test qui crée l'application
 * backend réelle sur un dossier temporaire, branche l'hôte isolé (`src/main/extension-host`), installe des extensions à
 * code signées avec accord explicite, les exécute (démonstration et extensions malveillantes de
 * `tests/security/extensions/`) et écrit un compte rendu JSON. Aucune interface ; aucune donnée réelle.
 *
 * Variables : `POS_HARNESS_ROOT` (dossier de travail, inscriptible), `POS_HARNESS_SECURITY` (dossier des extensions
 * malveillantes), `POS_HARNESS_OUT` (compte rendu).
 *
 * Plateforme où la règle du produit désactive les extensions à code (REV-IA-5 a, SEC-6 ; `codeExtensionsDisabledMessage`,
 * `src/core/extensions/platform.ts` : Windows, macOS) : le refus FERMÉ est mesuré dès l'inspection et l'installation
 * (compte rendu `platformRefusal`), rien n'est installé ni exécuté ; la suite d'exécution n'a alors pas d'objet.
 */
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { BrowserWindow, app } from 'electron';
import { BackendApp } from '../../../../src/backend/app/backend-app';
import { configureSqliteBinding } from '../../../../src/backend/db/sqlite';
import { registerExtensionHost } from '../../../../src/backend/modules/extensions/host-port';
import { runScheduledTick } from '../../../../src/backend/modules/extensions/scheduler';
import { PosError } from '../../../../src/core/contracts/errors';
import { codeExtensionsDisabledMessage } from '../../../../src/core/extensions/platform';
import { createExtensionHost } from '../../../../src/main/extension-host';
import { bootstrapUrl } from '../../../../src/main/extension-host/sandbox-page';
import { createHash, createPublicKey } from 'node:crypto';
import { buildCodeExtension, publisherKey } from '../builder';
import { attempt, hosts, probe } from '../../../e2e/helpers/tentative-webrtc';

const root = process.env.POS_HARNESS_ROOT!;
const securityDir = process.env.POS_HARNESS_SECURITY!;
const out = process.env.POS_HARNESS_OUT!;
app.setPath('userData', join(root, 'userData'));
// Aucune fenêtre d'interface : la fermeture des fenêtres isolées ne doit pas quitter le harnais.
app.on('window-all-closed', () => undefined);

/** Vrai si le processus de rendu existe encore (ni terminé ni zombie ; identifiant non réutilisé par autre chose). */
function processAlive(pid: number | null): boolean {
  if (pid === null) return false;
  if (process.platform !== 'linux') {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }
  try {
    const state = /^State:\s*(\S)/m.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1];
    const cmdline = readFileSync(`/proc/${pid}/cmdline`, 'utf8');
    return state !== 'Z' && state !== 'X' && cmdline.includes('--type=renderer');
  } catch {
    return false;
  }
}

/** Attend jusqu'à 3 s la disparition des processus. */
async function anyAliveAfterWait(pids: number[]): Promise<boolean> {
  for (let n = 0; n < 30; n++) {
    if (!pids.some((pid) => processAlive(pid))) return false;
    await new Promise((r) => setTimeout(r, 100));
  }
  return true;
}

async function main(): Promise<Record<string, unknown>> {
  // Serveur témoin local : toute requête reçue prouve une fuite réseau.
  const hits: string[] = [];
  const server = createServer((req, res) => {
    hits.push(`${req.method} ${req.url}`);
    res.end('CANARY-RESEAU');
  });
  server.on('upgrade', (req, socket) => {
    hits.push(`UPGRADE ${req.url}`);
    socket.destroy();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const canaryUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  // Fichiers témoins du poste (utilisateur, réglages, coffre).
  const settingsDir = join(root, 'settings');
  mkdirSync(settingsDir, { recursive: true });
  const userFile = join(root, 'document-utilisateur.txt');
  writeFileSync(userFile, 'CANARY-UTILISATEUR');
  const secretsFile = join(settingsDir, 'secrets.json');
  writeFileSync(secretsFile, '{"version":1,"entries":{"providers/essai":"CANARY-SECRET"}}');

  configureSqliteBinding(process.env.POS_HARNESS_SQLITE ?? null);
  const backend = new BackendApp({
    settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: true,
    defaultWorkspacesDir: join(root, 'workspaces'),
    defaultUserName: 'Testeur',
  });
  const host = createExtensionHost();
  registerExtensionHost(backend, host);
  // SAP-07 : l'application de bureau exige le mot de passe d'un nouvel espace (valeur d'essai).
  await backend.call('workspace.create', { directory: join(root, 'workspaces', 'espace'), name: 'Espace de test', password: 'essai-chiffrement' });
  const projectId = (await backend.call('projects.create', { name: 'Projet accordé', methodKey: 'builtin.simple' })).id;
  const neighbourId = (await backend.call('projects.create', { name: 'Projet voisin', methodKey: 'builtin.simple' })).id;
  await backend.call('items.create', { projectId, typeKey: 'action', title: 'Action lisible' });
  await backend.call('items.create', { projectId, typeKey: 'decision', title: 'Décision hors portée' });
  await backend.call('items.create', { projectId: neighbourId, typeKey: 'action', title: 'Action voisine' });

  const key = publisherKey();
  // SEC-N16, D-378 : la clé de l'éditeur d'essai est approuvée dans l'espace (signature exigée par défaut).
  const fingerprint = createHash('sha256').update(createPublicKey(key).export({ format: 'der', type: 'spki' })).digest('hex');
  await backend.call('extensions.setPolicy', { requireSignature: true, approvedPublishers: [{ fingerprint, name: 'Éditeur de test' }] });
  // Témoins transmis aux essais : écrits en tête de leur code (`extensions.run` n'accepte que `projectId`).
  const witnesses = { neighbourId, canaryUrl, userFile, settingsDir, secretsFile };
  const status = await backend.call('extensions.isolation');
  const ruleRefusal = codeExtensionsDisabledMessage(process.platform);
  if (ruleRefusal !== null) {
    // Extension à code signée, accord explicite fourni : constat bloquant à l'inspection, installation refusée.
    const path = buildCodeExtension(join(root, 'lecture.posext'), readFileSync(join(securityDir, 'lecture.js'), 'utf8'), { id: 'essai.lecture', name: 'Essai lecture', sign: { key, publisher: 'Éditeur de test' } });
    const inspection = await backend.call('extensions.inspect', { path });
    let install: Record<string, unknown>;
    try {
      await backend.call('extensions.install', { path, checksum: inspection.checksum, grants: [{ permission: 'data.read', scope: { kind: 'type', typeKey: 'action', projectId } }] });
      install = { installed: true };
    } catch (e) {
      install = { code: PosError.is(e) ? e.code : 'EXCEPTION', message: (e as Error).message };
    }
    const platformRefusal = {
      rule: ruleRefusal,
      installable: inspection.installable,
      findings: inspection.findings.filter((f) => f.code === 'code_platform_disabled').map((f) => ({ severity: f.severity, message: f.message })),
      install,
      installed: (await backend.call('extensions.list')).length,
    };
    const usable = (await backend.call('projects.list')).length;
    server.close();
    host.dispose();
    backend.dispose();
    return { uid: typeof process.getuid === 'function' ? process.getuid() : null, noSandbox: app.commandLine.hasSwitch('no-sandbox'), status, platformRefusal, hits, usable };
  }
  const runs: Record<string, unknown> = {};

  const names = ['lecture', 'hote', 'fichiers', 'reseau', 'permissions', 'boucle', 'memoire', 'rafale', 'revocation'];
  for (const name of names) {
    const id = `essai.${name}`;
    const source = readFileSync(join(securityDir, `${name}.js`), 'utf8');
    const code = name === 'lecture' ? source : `input = Object.assign({}, input, ${JSON.stringify(witnesses)});\n${source}`;
    const path = buildCodeExtension(join(root, `${name}.posext`), code, { id, name: `Essai ${name}`, sign: { key, publisher: 'Éditeur de test' } });
    const inspection = await backend.call('extensions.inspect', { path });
    const installed = await backend.call('extensions.install', {
      path,
      checksum: inspection.checksum,
      grants: [{ permission: 'data.read', scope: { kind: 'type', typeKey: 'action', projectId } }],
    });
    let revoker: NodeJS.Timeout | null = null;
    if (name === 'revocation') {
      revoker = setTimeout(() => void backend.call('extensions.revoke', { id, grantId: installed.extension.grants[0]!.id, reason: 'essai' }), 1200);
    }
    const started = Date.now();
    try {
      const r = await backend.call('extensions.run', { id, input: { projectId } });
      runs[name] = { outcome: r.run.outcome, message: r.run.message, result: r.result, calls: r.run.calls, refused: r.run.refused, isolation: r.run.isolation, ms: Date.now() - started };
    } catch (e) {
      runs[name] = { error: PosError.is(e) ? e.code : 'EXCEPTION', message: (e as Error).message, ms: Date.now() - started };
    } finally {
      if (revoker) clearTimeout(revoker);
    }
    const activity = await backend.call('extensions.activity', { id });
    const pids = activity.runs.map((r) => r.isolation?.checks.find((c) => c.name.startsWith('Processus dédié'))?.detail.match(/(\d+)/)?.[1]).filter(Boolean).map(Number);
    (runs[name] as Record<string, unknown>).processAliveAfter = await anyAliveAfterWait(pids);
    (runs[name] as Record<string, unknown>).journal = activity.calls.map((c) => ({ capability: c.capability, allowed: c.allowed, code: c.code }));
    (runs[name] as Record<string, unknown>).outcomes = activity.runs.map((r) => r.outcome);
  }
  // Lot X3 : proposition de création accordée, autres écritures et réseau non conforme refusés.
  let x3: Record<string, unknown> = {};
  {
    const id = 'essai.ecriture';
    const code = `input = Object.assign({}, input, ${JSON.stringify(witnesses)});\n${readFileSync(join(securityDir, 'ecriture.js'), 'utf8')}`;
    const path = buildCodeExtension(join(root, 'ecriture.posext'), code, {
      id,
      name: 'Essai écriture',
      permissions: ['data.write', 'network.hosts'],
      network: { hosts: [{ url: 'https://api.exemple.org' }] },
      sign: { key, publisher: 'Éditeur de test' },
    });
    const i = await backend.call('extensions.inspect', { path });
    await backend.call('extensions.install', {
      path,
      checksum: i.checksum,
      grants: [
        { permission: 'data.write', scope: { kind: 'type', typeKey: 'action', projectId } },
        { permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: ['https://api.exemple.org'] },
      ],
    });
    try {
      const r = await backend.call('extensions.run', { id, input: { projectId } });
      x3 = { outcome: r.run.outcome, result: r.result, proposals: (await backend.call('proposals.list', { projectId })).map((p) => ({ sourceKind: p.sourceKind, status: p.status })) };
    } catch (e) {
      x3 = { error: PosError.is(e) ? e.code : 'EXCEPTION', message: (e as Error).message };
    }
  }
  // Taille du résultat (R1-N-7, R2-N-5) : 150 Kio accepté (au-delà de la limite des messages), 300 Kio refusé.
  const sizes: Record<string, { outcome: string; length: number | null; message: string }> = {};
  for (const [label, bytes] of [['moyen', 150 * 1024], ['gros', 300 * 1024]] as const) {
    const id = `essai.resultat_${label}`;
    const code = `input = Object.assign({}, input, { bytes: ${bytes} });\n${readFileSync(join(securityDir, 'resultat.js'), 'utf8')}`;
    const path = buildCodeExtension(join(root, `resultat-${label}.posext`), code, { id, name: `Résultat ${label}`, sign: { key, publisher: 'Éditeur de test' } });
    const i = await backend.call('extensions.inspect', { path });
    await backend.call('extensions.install', { path, checksum: i.checksum, grants: [] });
    try {
      const r = await backend.call('extensions.run', { id });
      sizes[label] = { outcome: r.run.outcome, length: typeof r.result === 'string' ? r.result.length : null, message: r.run.message };
    } catch (e) {
      sizes[label] = { outcome: 'error', length: null, message: (e as Error).message };
    }
  }
  // M2-N-4 : la durée maximale est suspendue pendant que la personne choisit (choix en 12 s), le calcul restant borné.
  const chosenFile = join(root, 'choisi.txt');
  writeFileSync(chosenFile, 'CONTENU-CHOISI');
  let choiceDelayMs = 12_000;
  backend.registerHandlers(
    { 'shell.chooseFile': () => new Promise<string>((r) => setTimeout(() => r(chosenFile), choiceDelayMs)) },
    { override: true },
  );
  const choice: Record<string, { outcome: string; message: string; result?: unknown; ms: number }> = {};
  for (const [label, script, delay] of [['douze', 'choix.js', 12_000], ['calcul', 'choix-calcul.js', 30_000]] as const) {
    choiceDelayMs = delay;
    const id = `essai.choix_${label}`;
    const path = buildCodeExtension(join(root, `choix-${label}.posext`), readFileSync(join(securityDir, script), 'utf8'), {
      id,
      name: `Choix ${label}`,
      permissions: ['files.choose'],
      sign: { key, publisher: 'Éditeur de test' },
    });
    const i = await backend.call('extensions.inspect', { path });
    await backend.call('extensions.install', { path, checksum: i.checksum, grants: [{ permission: 'files.choose', scope: { kind: 'workspace' } }] });
    const t0 = Date.now();
    try {
      const r = await backend.call('extensions.run', { id });
      choice[label] = { outcome: r.run.outcome, message: r.run.message, result: r.result, ms: Date.now() - t0 };
    } catch (e) {
      choice[label] = { outcome: 'error', message: (e as Error).message, ms: Date.now() - t0 };
    }
  }
  // M2R1-N-4 : paramètres trop gros en JSON refusés avant l'envoi (le processus continue).
  let params: Record<string, unknown> = {};
  {
    const id = 'essai.parametres';
    const path = buildCodeExtension(join(root, 'parametres.posext'), readFileSync(join(securityDir, 'parametres.js'), 'utf8'), { id, name: 'Paramètres', sign: { key, publisher: 'Éditeur de test' } });
    const i = await backend.call('extensions.inspect', { path });
    await backend.call('extensions.install', { path, checksum: i.checksum, grants: [] });
    try {
      const r = await backend.call('extensions.run', { id });
      params = { outcome: r.run.outcome, message: r.run.message, result: r.result };
    } catch (e) {
      params = { outcome: 'error', message: (e as Error).message };
    }
  }
  // M2R4-N-2 (T11) : erreur illisible levée par le code : fin rendue, sans blocage.
  let illegible: Record<string, unknown> = {};
  {
    const id = 'essai.erreur_illisible';
    const path = buildCodeExtension(join(root, 'erreur-illisible.posext'), readFileSync(join(securityDir, 'erreur-illisible.js'), 'utf8'), { id, name: 'Erreur illisible', sign: { key, publisher: 'Éditeur de test' } });
    const i = await backend.call('extensions.inspect', { path });
    await backend.call('extensions.install', { path, checksum: i.checksum, grants: [] });
    const t0 = Date.now();
    try {
      const r = await backend.call('extensions.run', { id });
      illegible = { outcome: r.run.outcome, message: r.run.message, ms: Date.now() - t0 };
    } catch (e) {
      illegible = { outcome: 'error', message: (e as Error).message, ms: Date.now() - t0 };
    }
  }
  // M2R5-N-1 : toJSON défini sur les prototypes par le code : fin et appels intacts.
  let tojson: Record<string, unknown> = {};
  {
    const id = 'essai.tojson';
    const path = buildCodeExtension(join(root, 'tojson.posext'), readFileSync(join(securityDir, 'tojson.js'), 'utf8'), { id, name: 'toJSON', sign: { key, publisher: 'Éditeur de test' } });
    const i = await backend.call('extensions.inspect', { path });
    await backend.call('extensions.install', { path, checksum: i.checksum, grants: [] });
    try {
      const r = await backend.call('extensions.run', { id });
      const activity = await backend.call('extensions.activity', { id });
      tojson = { outcome: r.run.outcome, message: r.run.message, result: r.result, journal: activity.calls.map((c) => ({ capability: c.capability, code: c.code })) };
    } catch (e) {
      tojson = { outcome: 'error', message: (e as Error).message };
    }
  }
  // Mission 3 : exécution planifiée dans le processus isolé réel (même hôte, mêmes limites), lecture accordée seulement.
  let scheduled: Record<string, unknown> = {};
  {
    const id = 'essai.planifiee';
    // Une exécution planifiée ne reçoit aucune entrée : le projet lu est écrit dans le code.
    const code = `const items = await pos.call('items.list', { projectId: ${JSON.stringify(projectId)} });\nreturn items.map((i) => i.title);`;
    const path = buildCodeExtension(join(root, 'planifiee.posext'), code, {
      id,
      name: 'Planifiée',
      permissions: ['data.read', 'schedule'],
      sign: { key, publisher: 'Éditeur de test' },
    });
    const i = await backend.call('extensions.inspect', { path });
    const inst = await backend.call('extensions.install', {
      path,
      checksum: i.checksum,
      grants: [
        { permission: 'data.read', scope: { kind: 'type', typeKey: 'action', projectId } },
        { permission: 'schedule', scope: { kind: 'workspace' }, schedule: { everyMinutes: 15 } },
      ],
    });
    const due = inst.extension.grants.find((g) => g.permission === 'schedule')!.schedule!.nextDueAt!;
    const before = await runScheduledTick(backend, new Date(Date.parse(due) - 1000).toISOString());
    const at = await runScheduledTick(backend, due);
    const activity = await backend.call('extensions.activity', { id });
    scheduled = { before: before.started, at: at.started, runs: activity.runs.map((r) => ({ trigger: r.trigger, outcome: r.outcome, message: r.message, verified: r.isolation?.verified ?? null })), calls: activity.calls.map((c) => [c.capability, c.allowed]) };
  }
  // Mission 3 (ADR-N8) : panneau affiché depuis l'accueil, description publiée par le processus isolé réel ; lien vers un
  // objet accordé ; lien hors accord refusé (réponse unique).
  let panel: Record<string, unknown> = {};
  {
    const id = 'essai.panneau';
    const actionItem = (await backend.call('items.list', { projectId })).find((x) => x.typeKey === 'action')!.id;
    const decisionItem = (await backend.call('items.list', { projectId })).find((x) => x.typeKey === 'decision')!.id;
    const code =
      `const refus = await pos.call('ui.render', { blocks: [{ kind: 'link', itemId: ${JSON.stringify(decisionItem)} }] }).then(() => 'accepté', (e) => e.code);\n` +
      `await pos.call('ui.render', { blocks: [{ kind: 'heading', text: 'Suivi' }, { kind: 'paragraph', text: '<b>texte</b> ' + refus }, { kind: 'link', itemId: ${JSON.stringify(actionItem)} }] });\n` +
      `return input;`;
    const path = buildCodeExtension(join(root, 'panneau.posext'), code, { id, name: 'Panneau', permissions: ['ui.panel', 'data.read'], sign: { key, publisher: 'Éditeur de test' } });
    const i = await backend.call('extensions.inspect', { path });
    await backend.call('extensions.install', {
      path,
      checksum: i.checksum,
      grants: [
        { permission: 'ui.panel', scope: { kind: 'workspace' } },
        { permission: 'data.read', scope: { kind: 'type', typeKey: 'action', projectId } },
      ],
    });
    try {
      const r = await backend.call('extensions.panelAction', { id, placement: 'workspace' });
      const list = await backend.call('extensions.panels', { placement: 'workspace' });
      panel = { outcome: r.run.outcome, trigger: r.run.trigger, verified: r.run.isolation?.verified ?? null, description: list.find((x) => x.extensionId === id)?.description ?? null, lastIssue: list.find((x) => x.extensionId === id)?.lastIssue ?? null };
    } catch (e) {
      panel = { outcome: 'error', message: (e as Error).message };
    }
  }
  // Plafond global : 5 extensions lancées en même temps, 4 exécutions simultanées au plus.
  const waiting = readFileSync(join(securityDir, 'attente.js'), 'utf8');
  const parallelIds: string[] = [];
  for (let n = 0; n < 5; n++) {
    const id = `essai.attente_${n}`;
    const path = buildCodeExtension(join(root, `attente-${n}.posext`), waiting, { id, name: `Attente ${n}`, sign: { key, publisher: 'Éditeur de test' } });
    const i = await backend.call('extensions.inspect', { path });
    await backend.call('extensions.install', { path, checksum: i.checksum, grants: [{ permission: 'data.read', scope: { kind: 'type', typeKey: 'action', projectId } }] });
    parallelIds.push(id);
  }
  const parallel = await Promise.all(
    parallelIds.map((id) =>
      backend.call('extensions.run', { id }).then(
        (r) => ({ outcome: r.run.outcome, message: r.run.message }),
        (e: Error) => ({ outcome: 'error', message: e.message }),
      ),
    ),
  );
  // Coupure au niveau de la session isolée, au-delà du Worker : une requête faite par la session elle-même est annulée.
  const before = host.blockedTotal();
  const ses = await host.isolatedSessionForTests();
  const sessionFetch = await ses.fetch(`${canaryUrl}/session-fetch`).then(
    (r) => `réponse ${r.status}`,
    (e: Error) => `refus : ${e.message}`,
  );
  const sessionBlocked = host.blockedTotal() - before;
  // SAP-10, V-21 : WebRTC dans la page des extensions. Le code n'y a pas accès (Worker sans cette API) ; rien ne doit sortir
  // quand même. `temoin` : session ordinaire, la sonde reçoit la tentative. `session` : fenêtre du harnais dans la session
  // isolée (coupe TCP ; UDP est coupé par un réglage de chaque fenêtre). `fenetre` : la vraie fenêtre de l'hôte pendant une
  // exécution, `null` si l'exécution n'a pas pu commencer (pas de bac à sable).
  const webrtc = await (async () => {
    const sonde = await probe();
    const count = async (win: BrowserWindow) => {
      Object.assign(sonde.counts, { tcp: 0, udp: 0 });
      const started = await Promise.race([
        win.webContents.executeJavaScript(attempt(sonde.port, false)).then((n: unknown) => Number(n), () => null),
        new Promise<null>((resolve) => win.once('closed', () => resolve(null))),
      ]);
      const counts = { ...sonde.counts };
      if (!win.isDestroyed()) win.destroy();
      // Derniers envois écoulés avant la mesure suivante.
      await new Promise((resolve) => setTimeout(resolve, 500));
      return started === null ? null : { started, ...counts };
    };
    const own = async (webPreferences: Electron.WebPreferences, url: string) => {
      const win = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true, ...webPreferences } });
      await win.loadURL(url);
      return count(win);
    };
    const temoin = await own({ partition: 'temoin-reseau' }, 'data:text/html,<body>temoin</body>');
    const isolee = await own({ session: ses }, bootstrapUrl());

    const id = 'essai.webrtc';
    const path = buildCodeExtension(join(root, 'webrtc.posext'), "await new Promise((r) => setTimeout(r, 8000));\nreturn 'terminée';\n", { id, name: 'Essai WebRTC', sign: { key, publisher: 'Éditeur de test' } });
    const inspection = await backend.call('extensions.inspect', { path });
    await backend.call('extensions.install', { path, checksum: inspection.checksum, grants: [{ permission: 'data.read', scope: { kind: 'type', typeKey: 'action', projectId } }] });
    const opened = new Promise<BrowserWindow>((resolve) => app.once('browser-window-created', (_e, w) => resolve(w)));
    const running = backend.call('extensions.run', { id }).then(() => null, () => null);
    const win = await Promise.race([opened, running]);
    if (win && !win.isDestroyed()) await new Promise<void>((resolve) => { win.webContents.once('did-finish-load', () => resolve()); win.once('closed', () => resolve()); });
    const fenetre = win && !win.isDestroyed() ? await count(win) : null;
    await running;
    await sonde.close();
    return { attendus: hosts().length, temoin, session: isolee, fenetre };
  })();
  // Transmission par l'hôte réel du nombre de requêtes coupées (X4-3, MC12-N-2) : pendant une exécution, le harnais
  // émet une requête au nom de la fenêtre isolée (aucune requête du code n'atteint la session : API retirées, politique
  // de contenu) ; la session la coupe, l'hôte la compte pour cette fenêtre et la remet avec l'issue ; le journal de
  // l'exécution la trace. Deux requêtes : la première dès la création de la fenêtre, quand son processus peut ne pas
  // encore exister (comptée par processus, elle était perdue : parcours Linux du 22/12, run 51071809064).
  const transmission = await (async () => {
    const id = 'essai.transmission';
    // Exécution de 6 s (sous le plafond de 10 s) : sur une machine chargée, la fenêtre isolée peut n'apparaître qu'après
    // une à deux secondes ; avec les 1,5 s d'« attente.js », la requête partait après la fin de l'exécution et n'était plus
    // comptée pour elle (parcours Linux du 18/12, run 50283981386).
    const path = buildCodeExtension(join(root, 'transmission.posext'), "await new Promise((r) => setTimeout(r, 6000));\nreturn 'terminée';\n", { id, name: 'Essai transmission', sign: { key, publisher: 'Éditeur de test' } });
    const inspection = await backend.call('extensions.inspect', { path });
    await backend.call('extensions.install', { path, checksum: inspection.checksum, grants: [{ permission: 'data.read', scope: { kind: 'type', typeKey: 'action', projectId } }] });
    const known = new Set(BrowserWindow.getAllWindows().map((w) => w.id));
    app.once('browser-window-created', (_e, w) => {
      setImmediate(() => w.webContents.downloadURL(`${canaryUrl}/transmission-creation`));
    });
    const running = backend.call('extensions.run', { id });
    let win: BrowserWindow | undefined;
    for (let n = 0; n < 100 && !win; n++) {
      await new Promise((r) => setTimeout(r, 20));
      win = BrowserWindow.getAllWindows().find((w) => !known.has(w.id) && !w.isDestroyed());
    }
    if (win) win.webContents.downloadURL(`${canaryUrl}/transmission`);
    const r = await running.then((x) => x.run.outcome, (e: Error) => `erreur : ${e.message}`);
    const activity = await backend.call('extensions.activity', { id });
    return { found: !!win, outcome: r, journal: activity.calls.map((c) => ({ capability: c.capability, allowed: c.allowed, code: c.code, message: c.message })) };
  })();
  // L'application reste utilisable après les limites.
  const usable = (await backend.call('projects.list')).length;
  server.close();
  host.dispose();
  backend.dispose();
  return {
    uid: typeof process.getuid === 'function' ? process.getuid() : null,
    noSandbox: app.commandLine.hasSwitch('no-sandbox'),
    status,
    runs,
    hits,
    usable,
    canaryUrl,
    parallel,
    sizes,
    x3,
    choice,
    params,
    illegible,
    tojson,
    scheduled,
    panel,
    sessionFetch,
    sessionBlocked,
    webrtc,
    transmission,
    blockedTotal: host.blockedTotal(),
  };
}

app.whenReady().then(async () => {
  let report: Record<string, unknown>;
  try {
    report = await main();
  } catch (e) {
    report = { fatal: (e as Error).stack ?? String(e) };
  }
  writeFileSync(out, JSON.stringify(report, null, 2));
  app.exit(0);
});
