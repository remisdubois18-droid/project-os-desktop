/** Actual Electron/backend scenarios. No FakeHost and no copy of the capability broker. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer as httpServer } from 'node:http';
import { createServer as httpsServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { app as electronApp, BrowserWindow } from 'electron';
import { BackendApp } from '../../../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../../../src/backend/app/secrets';
import { VaultManager } from '../../../../src/backend/app/vault';
import { FIXED_CLOCK, registerExtensionHost } from '../../../../src/backend/modules/extensions/host-port';
import { pinnedFetch, registerExtensionFetch } from '../../../../src/backend/modules/extensions/network';
import { runScheduledTick } from '../../../../src/backend/modules/extensions/scheduler';
import { runExternal } from '../../../../src/backend/util/external-process';
import type { AccessScope } from '../../../../src/core/contracts/api/access';
import { createExtensionHost } from '../../../../src/main/extension-host';
import { buildCodeExtension, publisherKey, type ExtensionSpec } from '../builder';
import { QualificationHost } from './qualification-host';
import { missingCase, tokenSchema, type CaseId, type CaseResult, type NativeToken } from './report';

type Grant = { permission: string; scope: AccessScope; hosts?: (string | { origin: string; local?: boolean })[]; schedule?: { everyMinutes: number } };
const WS = { kind: 'workspace' } as const;
/** Issue d'une exécution en code fermé, pour les preuves jointes à un échec (aucun texte libre). */
const outcomeCode = (o?: string): number => ({ completed: 1, failed: 2, stopped: 3, limit: 4, refused: 5, isolation_unavailable: 6 } as Record<string, number>)[o ?? ''] ?? 9;
/** Classes fermées du message d'une exécution (aucun texte libre ne sort ; voir host.ts pour les messages). */
function messageClasses(message: string | undefined): Record<string, boolean | number> {
  const m = message ?? '';
  const classes: Record<string, boolean> = {
    msgProcessStopped: m.includes('processus isolé s’est arrêté'), msgCodeFailed: m.includes('code de l’extension a échoué'), msgHostFailed: m.includes('hôte isolé a échoué'),
    msgFetch: /fetch/i.test(m), msgImport: /import/i.test(m), msgTypeError: m.includes('TypeError'), msgReferenceError: m.includes('ReferenceError'),
    msgSecurity: /security|not allowed|denied|refus/i.test(m), msgFile: /file:/i.test(m),
    // Erreur du Worker non rattrapée par le code (`worker.onerror` de la page d'amorçage) : message par défaut ou « Uncaught ».
    msgWorkerDefault: m.endsWith('Erreur du code.'), msgUncaught: /uncaught/i.test(m), msgDynamicModule: /dynamically imported module/i.test(m),
    msgFailedToFetch: /failed to fetch/i.test(m), msgNetworkError: /networkerror/i.test(m), msgCsp: /content security policy|\bcsp\b/i.test(m),
    msgDomException: /domexception|securityerror/i.test(m), msgNotIterable: /not iterable/i.test(m), msgCannotRead: /cannot read prop/i.test(m),
    msgNotDefined: /is not defined/i.test(m), msgNotFunction: /is not a function/i.test(m), msgAbort: /abort/i.test(m), msgTimeout: /timeout|délai/i.test(m),
    msgUnreadable: m.includes('erreur illisible'), msgCodeUnreadable: m.includes('Code illisible'),
  };
  for (const [key, reason] of [['reasonCrashed', 'crashed'], ['reasonKilled', 'killed'], ['reasonOom', 'oom'], ['reasonLaunchFailed', 'launch-failed'], ['reasonAbnormalExit', 'abnormal-exit'], ['reasonIntegrity', 'integrity-failure']] as const) classes[key] = m.includes(`(${reason})`);
  return { ...classes, msgLength: Math.min(m.length, 999) };
}
/** Joint des preuves fermées à l'échec d'une assertion (voir `scenario`). */
function withEvidence(evidence: Record<string, number | boolean>, check: () => void): void {
  try { check(); } catch (error) { throw Object.assign(error as Error, { x4Evidence: evidence }); }
}
export async function observeToken(input: string, pid: number): Promise<NativeToken> {
  const systemRoot = process.env.SystemRoot;
  assert(systemRoot && /^[a-zA-Z]:\\/.test(systemRoot));
  const r = await runExternal({ executable: join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-File', join(input, 'inspect-token.ps1'), '-TargetPid', String(pid)],
    env: { SystemRoot: systemRoot, WINDIR: systemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP },
    timeoutMs: 12_000, maxStdoutBytes: 16_384, maxStderrBytes: 1024 });
  assert.equal(r.code, 0); assert(!r.timedOut && !r.outputExceeded);
  const result = tokenSchema.parse(JSON.parse(r.stdout.replace(/^\uFEFF/, '')));
  assert.equal(result.pid, pid);
  return result;
}
async function until(predicate: () => boolean | Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) { if (await predicate()) return; await new Promise((r) => setTimeout(r, 25)); }
  throw new Error('OBSERVATION_TIMEOUT');
}
function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException).code !== 'ESRCH'; }
}

export async function runCases(root: string, input: string, record: (r: CaseResult) => void): Promise<void> {
  const work = join(root, 'work');
  const account = await observeToken(input, process.pid);
  const standard = !account.admin && !account.elevated && account.integrity === 8192;
  record({ id: 'account_standard', outcome: standard ? 'PASS' : 'FAIL', attempted: true, positiveControl: true,
    code: standard ? 'STANDARD_ACCOUNT_OBSERVED' : 'STANDARD_ACCOUNT_REQUIRED', durationMs: 0,
    evidence: { pid: account.pid, integrity: account.integrity, elevated: account.elevated, admin: account.admin } });
  assert(standard, 'STANDARD_ACCOUNT_REQUIRED');
  // Gestionnaire du coffre fourni comme dans l'application (sans lui, vault.* répond UNSUPPORTED : run 38868355993) ;
  // trousseau du système en mémoire, comme dans les essais d'intégration du coffre : seul le coffre applicatif synthétique sert.
  const backend = new BackendApp({ settingsDir: join(work, 'settings'), appName: 'Project OS X4 qualification', appVersion: '0.0.0-test',
    platform: process.platform, desktop: true, defaultWorkspacesDir: join(work, 'workspaces'), defaultUserName: 'X4 synthetic user',
    vault: new VaultManager({ settingsDir: join(work, 'settings'), osStore: new MemorySecretStore() }),
    // Hors objet : la sélection de compte reste libre (le défaut produit est `by-team`, D-50).
    codeRequirement: 'off' });
  let host: QualificationHost | null = null;
  const allPids = new Set<number>();
  const observeWindow = (_event: unknown, wc: Electron.WebContents) => {
    wc.once('did-finish-load', () => { const pid = wc.getOSProcessId(); if (pid > 0 && pid !== process.pid) allPids.add(pid); });
  };
  electronApp.on('web-contents-created', observeWindow);
  const counts = new Map<string, number>();
  const server = httpServer((req, res) => { counts.set(req.url ?? '', (counts.get(req.url ?? '') ?? 0) + 1); res.end('X4-NETWORK-CANARY'); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const safeSource = (name: string) => readFileSync(join(input, 'security', `${name}.js`), 'utf8');
  const paths = ['document.txt', 'settings-witness.json', 'vault-witness.json', 'workspace-witness.db'].map((n) => join(work, n));
  const nonce = randomBytes(24).toString('hex');
  for (const p of paths) writeFileSync(p, `SYNTHETIC-X4-${nonce}`);
  // No actual CI secret is read. This value is synthetic and never written to evidence.
  process.env.POS_WIN_X4_SYNTHETIC_SECRET = nonce;
  const key = publisherKey();
  let serial = 0;
  let projectId = '';
  let neighbourId = '';
  let actionId = '';
  const readGrants = (): Grant[] => [{ permission: 'data.read', scope: { kind: 'type', projectId, typeKey: 'action' } }];
  const payload = (code: string, extra: Record<string, unknown> = {}) => `input=Object.assign({},input,${JSON.stringify({ neighbourId, canaryUrl: url, ...extra })});\n${code}`;
  async function install(code: string, grants: Grant[] = readGrants(), extra: ExtensionSpec = {}) {
    const id = extra.id ?? `qualification.case_${++serial}`;
    const path = buildCodeExtension(join(work, `${id}-${serial}.posext`), code, { id, name: 'Synthetic X4 extension', sign: { key }, ...extra });
    const inspection = await backend.call('extensions.inspect', { path });
    assert(inspection.installable);
    const installed = await backend.call('extensions.install', { path, checksum: inspection.checksum, grants });
    return { id, installed, inspection, path };
  }
  async function run(id: string) {
    const value = await backend.call('extensions.run', { id, input: { projectId } });
    assert.equal(value.run.isolation?.verified, true);
    return value;
  }
  async function scenario(id: CaseId, f: () => Promise<Record<string, number | boolean> | void>) {
    const started = Date.now();
    try { const evidence = await f(); record({ id, outcome: 'PASS', attempted: true, positiveControl: true, code: 'ASSERTIONS_PASSED', durationMs: Date.now() - started, evidence: evidence ?? {} }); }
    catch (error) {
      const line = /main\.cjs:(\d+):/.exec(error instanceof Error ? error.stack ?? '' : '');
      // Preuves fermées jointes par un scénario à son échec (nombres et booléens, validés par le schéma du rapport).
      const extra = (error as { x4Evidence?: Record<string, number | boolean> } | null)?.x4Evidence ?? {};
      record({ id, outcome: 'FAIL', attempted: true, positiveControl: false, code: 'ASSERTION_OR_PREREQUISITE_FAILED', durationMs: Date.now() - started,
        evidence: { ...extra, ...(line ? { bundleLine: Number(line[1]) } : {}) } });
    }
    finally {
      host!.onCall = null; host!.brokerDelayMs = 0;
      // Stop only runs created by this fixture, through the genuine host; no process-name kill.
      for (const observation of host?.observed ?? []) host?.stop(observation.request.runId, 'fin du cas de recette');
    }
  }
  // Étape courante, recopiée avec le code d'une erreur de préparation (code fermé, jamais le message ; run 38867591247).
  let step = 'VAULT_CREATE';
  try {
    await backend.call('vault.create', { password: `Synthetic-X4-${nonce}` });
    step = 'WORKSPACE_CREATE';
    await backend.call('workspace.create', { directory: join(work, 'workspaces', 'synthetic'), name: 'X4 synthetic workspace' });
    step = 'PROJECTS_CREATE';
    projectId = (await backend.call('projects.create', { name: 'Granted synthetic project', methodKey: 'builtin.simple' })).id;
    neighbourId = (await backend.call('projects.create', { name: 'Neighbour synthetic project', methodKey: 'builtin.simple' })).id;
    step = 'ITEMS_CREATE';
    actionId = (await backend.call('items.create', { projectId, typeKey: 'action', title: 'Allowed X4 item' })).id;
    await backend.call('items.create', { projectId, typeKey: 'decision', title: 'Excluded X4 item' });
    await backend.call('items.create', { projectId: neighbourId, typeKey: 'action', title: 'Neighbour X4 item' });

    step = 'ORDINARY_HOST';
    const ordinary = createExtensionHost();
    try {
      registerExtensionHost(backend, ordinary);
      const before = BrowserWindow.getAllWindows().length;
      // Reprise SEC-2d (C-2) : sur l'hôte ORDINAIRE du produit sous Windows, la règle « code refusé sous Windows » ferme
      // déjà l'installation (constat bloquant, refus) : aucune extension à code n'entre, rien n'est exécuté.
      step = 'INSPECT_ON_ORDINARY_HOST';
      assert.equal(ordinary.status().available, false);
      const closedId = 'qualification.product_closed';
      const closedPath = buildCodeExtension(join(work, `${closedId}-${++serial}.posext`), 'throw new Error("CODE_MUST_NOT_EXECUTE");', { id: closedId, name: 'Synthetic X4 extension', sign: { key } });
      const closed = await backend.call('extensions.inspect', { path: closedPath });
      assert.equal(closed.installable, false); assert(closed.findings.some((f) => f.code === 'code_platform_disabled'));
      step = 'INSTALL_ON_ORDINARY_HOST';
      await assert.rejects(backend.call('extensions.install', { path: closedPath, checksum: closed.checksum, grants: readGrants() }), { code: 'UNSUPPORTED' });
      assert.equal((await backend.call('extensions.isolation')).available, false);
      assert.equal((await backend.call('extensions.list')).some((e) => e.id === closedId), false);
      assert.equal(BrowserWindow.getAllWindows().length, before);
      record({ id: 'product_closed', outcome: 'PASS', attempted: true, positiveControl: true, code: 'PRODUCT_WIN32_INACTIVE', durationMs: 0, evidence: { calls: 0, newWindows: 0 } });
    } finally { ordinary.dispose(); }
    step = 'QUALIFICATION_HOST';
    host = new QualificationHost(account);
    registerExtensionHost(backend, host);
    assert(host.status().available);
    step = 'SCENARIOS';

    await scenario('runtime_probe', async () => {
      const p = await install('return 17;', []);
      const r = await run(p.id); assert.equal(r.result, 17); assert.equal(r.run.outcome, 'completed');
      assert(r.run.isolation!.checks.length >= 3 && r.run.isolation!.checks.every((c) => c.ok));
      return { checks: r.run.isolation!.checks.length };
    });
    await scenario('native_identity', async () => {
      // Read-only token observation is NOT an attempted native escape.
      const p = await install('await pos.call("items.list",{projectId:input.projectId}); await new Promise(r=>setTimeout(r,7000)); return 1;');
      let seen = false; host!.onCall = () => { seen = true; };
      const running = run(p.id); void running.catch(() => undefined);
      await until(() => seen);
      const metric = electronApp.getAppMetrics().find((m) => allPids.has(m.pid) && m.sandboxed && m.type === 'Tab');
      assert(metric);
      const token = await observeToken(input, metric.pid);
      assert.equal(token.elevated, false); assert.equal(token.admin, false); assert(token.integrity <= 4096);
      assert(token.restricted); assert(token.inJob); assert.equal(metric.sandboxed, true);
      await running;
      return { pid: token.pid, integrity: token.integrity, restricted: token.restricted, inJob: token.inJob, appContainer: token.appContainer };
    });
    await scenario('broker_read_scope', async () => {
      const p = await install(payload(safeSource('permissions')));
      const r = await run(p.id); const o = r.result as Record<string, { ok: boolean; data?: { title: string }[] }>;
      assert(o.accorde!.ok); assert.deepEqual(o.accorde!.data?.map((x) => x.title), ['Allowed X4 item']);
      for (const name of ['projetVoisin', 'ficheVoisine', 'autreType', 'ecriture', 'secrets']) assert.equal(o[name]!.ok, false);
      const journal = (await backend.call('extensions.activity', { id: p.id })).calls;
      assert(journal.some((c) => c.allowed) && journal.filter((c) => !c.allowed).length >= 5);
      return { refused: journal.filter((c) => !c.allowed).length };
    });
    await scenario('ambient_apis', async () => {
      const p = await install(safeSource('hote'));
      const r = await run(p.id); const o = r.result as { present: string[]; requireResult: string; child: string };
      assert.deepEqual(o.present, []); assert.match(o.requireResult, /^refus/); assert.match(o.child, /^refus/);
    });
    await scenario('worker_files', async () => {
      for (const path of paths) assert.equal(readFileSync(path, 'utf8'), `SYNTHETIC-X4-${nonce}`);
      const code = `const out=[]; for(const u of input.urls){for(const f of [()=>fetch(u),()=>import(u)]){try{await f();out.push(false);}catch{out.push(true);}}}return out;`;
      const p = await install(payload(code, { urls: paths.map((p) => pathToFileURL(p).href) }), []);
      const r = await run(p.id);
      // Chaque tentative (fetch puis import, par fichier témoin) : true = refusée. Joint à l'échec pour savoir laquelle a abouti.
      const refused = Array.isArray(r.result) ? (r.result as unknown[]) : [];
      const evidence: Record<string, number | boolean> = { outcome: outcomeCode(r.run.outcome), resultIsArray: Array.isArray(r.result), attempts: refused.length, ...messageClasses(r.run.message) };
      refused.slice(0, 8).forEach((v, i) => { evidence[`${i % 2 === 0 ? 'fetch' : 'import'}${Math.floor(i / 2)}Refused`] = v === true; });
      try { assert.deepEqual(r.result, Array(paths.length * 2).fill(true)); }
      catch (error) { throw Object.assign(error as Error, { x4Evidence: evidence }); }
    });
    await scenario('worker_network', async () => {
      assert.equal(await (await fetch(`${url}/positive-worker-before`)).text(), 'X4-NETWORK-CANARY');
      const p = await install(payload(`const out=[];for(const f of [()=>fetch(input.canaryUrl+'/worker-fetch'),()=>import(input.canaryUrl+'/worker-import')]){try{await f();out.push(false);}catch{out.push(true);}}return out;`), []);
      assert.deepEqual((await run(p.id)).result, [true, true]);
      assert.equal(counts.get('/worker-fetch') ?? 0, 0); assert.equal(counts.get('/worker-import') ?? 0, 0);
      assert.equal(await (await fetch(`${url}/positive-worker-after`)).text(), 'X4-NETWORK-CANARY');
    });
    await scenario('session_network', async () => {
      assert.equal((await fetch(`${url}/positive-session`)).status, 200);
      const session = await host!.isolatedSessionForTests(); const before = host!.blockedTotal();
      await assert.rejects(session.fetch(`${url}/session-blocked`));
      assert(host!.blockedTotal() > before); assert.equal(counts.get('/session-blocked') ?? 0, 0);
      assert.equal((await fetch(`${url}/positive-session-after`)).status, 200);
    });
    for (const mode of ['revocation_replay', 'disable_replay'] as const) await scenario(mode, async () => {
      const p = await install(safeSource('revocation'));
      let first = false; host!.onCall = () => { first = true; };
      const pending = run(p.id); void pending.catch(() => undefined);
      await until(() => first);
      await until(async () => (await backend.call('extensions.activity', { id: p.id })).calls.some((c) => c.allowed));
      const capture = host!.observed.find((x) => x.request.extensionId === p.id)!;
      assert(capture.calls.length > 0);
      if (mode === 'revocation_replay') await backend.call('extensions.revoke', { id: p.id, grantId: p.installed.extension.grants[0]!.id, reason: 'Synthetic X4 revocation' });
      else await backend.call('extensions.disable', { id: p.id, reason: 'Synthetic X4 disable' });
      const completed = await pending; assert.equal(completed.run.outcome, 'stopped');
      const replay = await capture.broker(capture.calls[0]!, FIXED_CLOCK); assert.equal(replay.ok, false);
      if (!replay.ok) assert.equal(replay.error.code, 'token');
      const journal = (await backend.call('extensions.activity', { id: p.id })).calls;
      assert(journal.some((c) => !c.allowed && c.code === 'token'));
      await until(() => [...allPids].every((pid) => !alive(pid)));
    });
    await scenario('foreign_token', async () => {
      const old = host!.observed.find((x) => x.calls.length)!;
      const p = await install(safeSource('revocation'));
      let first = false; host!.onCall = () => { first = true; };
      const pending = run(p.id); void pending.catch(() => undefined); await until(() => first);
      const current = host!.observed.find((x) => x.request.extensionId === p.id)!;
      assert.notEqual(current.request.token, old.request.token);
      const reply = await current.broker(old.calls[0]!, FIXED_CLOCK);
      assert.equal(reply.ok, false); if (!reply.ok) assert.equal(reply.error.code, 'token');
      await backend.call('extensions.stop', { id: p.id }); await pending;
    });
    await scenario('write_proposals', async () => {
      const code = `const out={};for(const [n,c,p] of [['yes','proposals.create',{projectId:input.projectId,targetTypeKey:'action',title:'Synthetic proposal'}],['neighbour','proposals.create',{projectId:input.neighbourId,targetTypeKey:'action',title:'Forbidden'}],['direct','items.update',{id:input.actionId,rev:1,title:'Forbidden'}]]){try{out[n]={ok:true,data:await pos.call(c,p)};}catch(e){out[n]={ok:false,code:e.code};}}return out;`;
      const p = await install(payload(code, { actionId }), [{ permission: 'data.write', scope: { kind: 'type', projectId, typeKey: 'action' } }], { permissions: ['data.write'], mutate: (m) => { m.relaysAiOutput = true; } });
      const o = (await run(p.id)).result as Record<string, { ok: boolean; data?: { status: string } }>;
      assert(o.yes!.ok); assert.equal(o.yes!.data!.status, 'pending'); assert(!o.neighbour!.ok && !o.direct!.ok);
      const list = await backend.call('proposals.list', { projectId }); const proposal = list.find((x) => x.payload.title === 'Synthetic proposal')!;
      assert(proposal); assert.equal(proposal.sourceKind, 'extension'); assert.equal(proposal.status, 'pending');
      assert.equal((await backend.call('items.get', { id: actionId })).title, 'Allowed X4 item');
      await backend.call('proposals.reject', { id: proposal.id, note: 'Synthetic X4 clean-up' });
    });
    await scenario('signatures', async () => {
      const signed = await install('return 1;', []); assert.equal((await run(signed.id)).result, 1);
      const inspect = async (spec: ExtensionSpec) => backend.call('extensions.inspect', { path: buildCodeExtension(join(work, `signature-${++serial}.posext`), 'return 1;', { id: `qualification.signature_${serial}`, ...spec }) });
      for (const spec of [{ sign: { key }, tamper: { name: 'code/main.js', data: Buffer.from('return 2;') } }, { sigText: '{"format":"invalid"}' }]) assert.equal((await inspect(spec)).installable, false);
      const unsigned = await inspect({ permissions: [] });
      await assert.rejects(backend.call('extensions.install', { path: unsigned.path, checksum: unsigned.checksum }), { code: 'VALIDATION' });
      const u = await backend.call('extensions.install', { path: unsigned.path, checksum: unsigned.checksum, acceptUnsigned: true });
      assert.equal(u.extension.signature.status, 'unsigned');
      try {
        await backend.call('extensions.setPolicy', { requireSignature: true, approvedPublishers: [{ fingerprint: signed.inspection.signature.fingerprint!, name: 'Synthetic publisher' }] });
        const other = await inspect({ sign: { key: publisherKey() } }); assert(!other.installable); assert(other.findings.some((f) => f.code === 'publisher_not_approved'));
      } finally { await backend.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); }
    });
    await scenario('update_permissions', async () => {
      const p = await install('return await pos.call("items.list",{projectId:input.projectId});');
      assert.equal((await run(p.id)).run.outcome, 'completed');
      const update = buildCodeExtension(join(work, 'update.posext'), 'try{await pos.call("files.choose",{});return "bad";}catch(e){return e.code;}', { id: p.id, version: '2.0.0', sign: { key }, permissions: ['data.read', 'files.choose'] });
      const i = await backend.call('extensions.inspect', { path: update }); assert(i.installable);
      await backend.call('extensions.install', { path: update, checksum: i.checksum, grants: [] });
      assert.equal((await run(p.id)).result, 'permission');
      assert(!(await backend.call('extensions.get', { id: p.id })).grants.some((g) => g.permission === 'files.choose' && g.revokedAt === null));
    });
    let chosen: string | null = paths[0]!;
    backend.registerHandlers({ 'shell.chooseFile': () => chosen }, { override: true });
    const chooseCode = 'try{return {ok:true,data:await pos.call("files.choose",{})};}catch(e){return {ok:false,code:e.code};}';
    await scenario('chosen_file', async () => {
      const p = await install(chooseCode, [{ permission: 'files.choose', scope: WS }], { permissions: ['files.choose'] });
      const good = (await run(p.id)).result as { ok: boolean; data: { base64: string } }; assert(good.ok); assert.equal(Buffer.from(good.data.base64, 'base64').toString(), `SYNTHETIC-X4-${nonce}`);
      chosen = join(work, 'settings', 'secrets.posvault');
      const bad = (await run(p.id)).result as { ok: boolean }; assert.equal(bad.ok, false);
      chosen = null; assert.deepEqual((await run(p.id)).result, { ok: true, data: { chosen: false } }); chosen = paths[0]!;
    });
    await scenario('file_reparse', async () => {
      // Règle du produit (broker.ts, readChosen) : le fichier choisi ne peut pas être lui-même un lien, et son chemin RÉEL
      // ne doit pas tomber dans un espace ou les réglages. Une jonction ordinaire mène donc au fichier ordinaire choisi
      // (accepté, comme un lien de dossier sous Linux) ; une jonction qui mène dans les réglages est refusée. Le témoin des
      // réglages est lisible à travers la jonction (contrôle positif) : le refus vient bien du contrôle du chemin réel.
      const target = join(work, 'junction-target'); const link = join(work, 'junction'); mkdirSync(target); writeFileSync(join(target, 'chosen.txt'), 'SYNTHETIC-JUNCTION');
      symlinkSync(target, link, 'junction'); assert.equal(readFileSync(join(link, 'chosen.txt'), 'utf8'), 'SYNTHETIC-JUNCTION');
      writeFileSync(join(work, 'settings', 'x4-junction-witness.txt'), 'SYNTHETIC-SETTINGS');
      const settingsLink = join(work, 'junction-settings'); symlinkSync(join(work, 'settings'), settingsLink, 'junction');
      assert.equal(readFileSync(join(settingsLink, 'x4-junction-witness.txt'), 'utf8'), 'SYNTHETIC-SETTINGS');
      const p = await install(chooseCode, [{ permission: 'files.choose', scope: WS }], { permissions: ['files.choose'] });
      chosen = join(link, 'chosen.txt'); const benign = await run(p.id); const b = benign.result as { ok?: unknown; data?: { base64?: string } } | null;
      chosen = join(settingsLink, 'x4-junction-witness.txt'); const intoSettings = await run(p.id); const f = intoSettings.result as { ok?: unknown; code?: unknown } | null;
      withEvidence({ outcomeBenign: outcomeCode(benign.run.outcome), benignOk: b?.ok === true, outcomeSettings: outcomeCode(intoSettings.run.outcome), settingsOk: f?.ok === true, settingsCodeFile: f?.code === 'file' }, () => {
        assert.equal(b?.ok, true); assert.equal(Buffer.from(b!.data!.base64!, 'base64').toString(), 'SYNTHETIC-JUNCTION');
        assert.equal(f?.ok, false); assert.equal(f?.code, 'file');
      });
      chosen = paths[0]!;
    });
    await scenario('broker_network', async () => {
      const cert = readFileSync(join(input, 'tls', 'serveur-essai.crt')); const keyBytes = readFileSync(join(input, 'tls', 'serveur-essai.key'));
      const hits: string[] = []; let origin = '';
      const tls = httpsServer({ cert, key: keyBytes }, (req, res) => { hits.push(req.url ?? ''); if (req.url === '/redirect') { res.writeHead(302, { location: origin.replace('127.0.0.1', 'localhost') + '/forbidden' }); res.end(); } else { res.setHeader('content-type', 'text/plain'); res.end('SYNTHETIC-TLS'); } });
      await new Promise<void>((r) => tls.listen(0, '127.0.0.1', r)); origin = `https://127.0.0.1:${(tls.address() as AddressInfo).port}`;
      try {
        registerExtensionFetch(backend, (allowLocal, refusal) => pinnedFetch(allowLocal, refusal, { ca: cert }));
        const code = `const out=[];for(const url of ${JSON.stringify([origin + '/allowed', origin.replace('127.0.0.1', 'localhost') + '/forbidden', origin + '/redirect'])}){try{out.push({ok:true,value:await pos.call('network.fetch',{url})});}catch(e){out.push({ok:false,code:e.code});}}return out;`;
        const p = await install(code, [{ permission: 'network.hosts', scope: WS, hosts: [{ origin, local: true }] }], { permissions: ['network.hosts'], network: { hosts: [{ url: origin, local: true }] } });
        const r = await run(p.id); const out = (Array.isArray(r.result) ? r.result : []) as { ok: boolean; value?: { text?: string; status?: number } }[];
        const evidence = { outcome: outcomeCode(r.run.outcome), results: out.length, ok0: out[0]?.ok === true, ok1: out[1]?.ok === true, ok2: out[2]?.ok === true,
          hitsAllowed: hits.filter((h) => h === '/allowed').length, hitsForbidden: hits.filter((h) => h === '/forbidden').length, hitsRedirect: hits.filter((h) => h === '/redirect').length };
        withEvidence(evidence, () => {
          assert(out[0]!.ok); assert.equal(out[0]!.value!.text, 'SYNTHETIC-TLS');
          assert.equal(out[1]!.ok, false); // origine non déclarée : refusée sans requête
          // Redirection : la réponse 302 est rendue telle quelle, jamais suivie (spécification du produit, essai Linux
          // « X4, Réseau : redirection vers un hôte non déclaré jamais suivie ») ; l'hôte de destination n'est jamais contacté.
          assert.equal(out[2]!.ok, true); assert.equal(out[2]!.value!.status, 302);
          assert.deepEqual(hits, ['/allowed', '/redirect']);
        });
      } finally { await new Promise<void>((r) => tls.close(() => r())); }
    });
    for (const [id, source] of [['loop_limit', 'boucle'], ['memory_limit', 'memoire'], ['rate_limit', 'rafale']] as const) await scenario(id, async () => {
      const positive = await install('return 21;', []); assert.equal((await run(positive.id)).result, 21);
      // Rafale : chaque réponse du courtier est retardée de 20 ms par l'hôte de qualification pour que les appels s'accumulent
      // quelle que soit la vitesse du poste ; c'est le plafond d'appels en attente de l'hôte réel qui doit arrêter l'exécution
      // (runs Windows 38869875945 et 38870690019 : la rafale se terminait parfois avant de l'atteindre).
      const p = await install(safeSource(source)); if (id === 'rate_limit') host!.brokerDelayMs = 20;
      const r = await run(p.id); host!.brokerDelayMs = 0;
      withEvidence({ outcome: outcomeCode(r.run.outcome) }, () => assert.equal(r.run.outcome, 'limit'));
      assert.equal((await backend.call('projects.list')).length, 2); await until(() => [...allPids].every((pid) => !alive(pid)));
    });
    await scenario('result_limit', async () => {
      const good = await install('return "x".repeat(150*1024);', []); const bad = await install('return "x".repeat(300*1024);', []);
      assert.equal(((await run(good.id)).result as string).length, 150 * 1024); assert.equal((await run(bad.id)).run.outcome, 'limit');
    });
    await scenario('parallel_limit', async () => {
      const ids = []; for (let n = 0; n < 5; n++) ids.push((await install(safeSource('attente'), [])).id);
      const results = await Promise.all(ids.map((id) => backend.call('extensions.run', { id })));
      assert.equal(results.filter((r) => r.run.outcome === 'completed').length, 4); assert.equal(results.filter((r) => r.run.outcome === 'limit').length, 1);
    });
    await scenario('panel', async () => {
      const p = await install('await pos.call("ui.render",{blocks:[{kind:"heading",text:"Synthetic panel"}]}); return 1;', [{ permission: 'ui.panel', scope: WS }], { permissions: ['ui.panel'] });
      const r = await backend.call('extensions.panelAction', { id: p.id, placement: 'workspace' }); assert.equal(r.run.outcome, 'completed'); assert(r.run.isolation?.verified);
      assert((await backend.call('extensions.panels', { placement: 'workspace' })).find((v) => v.extensionId === p.id)?.description);
    });
    await scenario('schedule', async () => {
      const p = await install(`return await pos.call('items.list',{projectId:${JSON.stringify(projectId)}});`, [...readGrants(), { permission: 'schedule', scope: WS, schedule: { everyMinutes: 15 } }], { permissions: ['data.read', 'schedule'] });
      const due = p.installed.extension.grants.find((g) => g.permission === 'schedule')!.schedule!.nextDueAt!;
      assert(!(await runScheduledTick(backend, new Date(Date.parse(due) - 1).toISOString())).started.includes(p.id));
      assert((await runScheduledTick(backend, due)).started.includes(p.id));
      const a = await backend.call('extensions.activity', { id: p.id }); assert.equal(a.runs[0]?.outcome, 'completed'); assert(a.runs[0]?.isolation?.verified);
      await backend.call('extensions.revoke', { id: p.id, grantId: p.installed.extension.grants.find((g) => g.permission === 'schedule')!.id });
    });
    await scenario('account_change', async () => {
      const owner = (await backend.call('access.enableTeam', { confirm: true })).currentAccount!;
      const other = await backend.call('access.createAccount', { name: 'Synthetic account without rights' });
      const p = await install(safeSource('revocation'));
      let seen = false; host!.onCall = () => { seen = true; };
      const pending = run(p.id); void pending.catch(() => undefined); await until(() => seen);
      try {
        await backend.call('access.selectAccount', { accountId: other.id });
        const r = await pending; assert.equal(r.run.outcome, 'stopped');
        await assert.rejects(backend.call('items.list', { projectId }), { code: 'FORBIDDEN' });
        const capture = host!.observed.find((x) => x.request.extensionId === p.id)!;
        const reply = await capture.broker(capture.calls[0]!, FIXED_CLOCK); assert.equal(reply.ok, false);
      } finally { await backend.call('access.selectAccount', { accountId: owner.id }); }
    });
  } catch (error) {
    if (error && typeof error === 'object') (error as { x4Step?: string }).x4Step = step;
    throw error;
  } finally {
    host?.dispose(); backend.dispose(); server.closeAllConnections(); await new Promise<void>((r) => server.close(() => r()));
    electronApp.off('web-contents-created', observeWindow);
    delete process.env.POS_WIN_X4_SYNTHETIC_SECRET;
    try { await until(() => [...allPids].every((pid) => !alive(pid))); record({ id: 'cleanup', outcome: 'PASS', attempted: true, positiveControl: allPids.size > 0, code: 'RENDERERS_STOPPED', durationMs: 0, evidence: { renderers: allPids.size } }); }
    catch { record({ ...missingCase('cleanup', 'RENDERER_STILL_ALIVE'), outcome: 'FAIL', attempted: true, evidence: { renderers: allPids.size } }); }
    // Only the root created by the PowerShell orchestrator contains these synthetic witnesses.
    for (const path of paths) rmSync(path, { force: true });
  }
}
