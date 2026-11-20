/**
 * BAO-9, relance D-264/D-265, étape R-2 (UC-25, UC-32) — la phrase d'envoi réglée est une donnée gardée et **répliquée** :
 * - deux postes et un point réels, en processus (montage de `bao-7-deux-postes.test.ts`) : la phrase du projet et celle de
 *   l'espace réglées sur A sont reçues sur N, à l'identique au point ; réglage concurrent de la même révision sur A et N :
 *   la règle de révision commune s'applique (le second est refusé au point ; limite commune : le poste refusé garde sa
 *   valeur tant que la personne n'agit pas) ; « Revenir à la phrase de l'espace » réglé sur N revient sur A et au point ;
 * - export anonymisé : le texte libre de la phrase est passé au remplacement général (nom connu de l'espace, adresse) ;
 * - fichier du projet (F1A) : la ligne du projet est reprise, jamais celle de l'espace.
 */
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { enteredValues, RECOVERY_FIELDS, type RecoveryChange } from '../../src/backend/modules/sync/recovery-fields';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { minutesMailBody } from '../../src/core/connectors/send-choice';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
  });
}

const ROWS = (x: BackendApp) =>
  x.requireSession().db.all<{ id: string; project_id: string | null; body: string | null; updated_by: string; rev: number }>(
    'SELECT id, project_id, body, updated_by, rev FROM mailsend_phrases ORDER BY id',
  );
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

async function world() {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token;
  const n = app('N');
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n, nina };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(run.realigned ?? false).toBe(false);
  expect(failedHere(x)).toEqual([]);
  return run;
};

const PROJET = 'Bonjour à l’équipe {{projet}},\n\nVoici le compte rendu[ « {{reunion}} »][ ({{version_compte_rendu}})].';
const ESPACE = 'Madame, Monsieur,\n\nLe compte rendu[ de « {{reunion}} »] est joint.';

describe('BAO-9 R-2 : phrase d’envoi réglée, sur deux postes et un point', () => {
  it('réglée sur A, reçue sur N (projet et espace) ; concurrence sous la règle de révision ; un geste de N les remet ensemble', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await sync(w.a);
    await sync(w.n);

    await w.a.call('mailsend.setWorkspacePhrase', { body: ESPACE, rev: 0 });
    await w.a.call('mailsend.setProjectPhrase', { projectId: project.id, body: PROJET, rev: 0 });
    const sent = w.a.requireSession().db.all<{ method: string }>(`SELECT method FROM sync_ops WHERE method LIKE 'mailsend.%' ORDER BY rowid`).map((o) => o.method);
    expect(sent).toEqual(['mailsend.setWorkspacePhrase', 'mailsend.setProjectPhrase']);
    // Rejeu et dossier de récupération (`update('body')`) : l'opération journalisée porte la clé `body` et sa valeur est versée.
    for (const [method, expected] of [['mailsend.setWorkspacePhrase', ESPACE], ['mailsend.setProjectPhrase', PROJET]] as const) {
      expect(RECOVERY_FIELDS[method]).toEqual({ kind: 'update', fields: ['body'] });
      const op = w.a.requireSession().db.get<{ changes: string | null; params: string; transactions: number }>(`SELECT changes, params, transactions FROM sync_ops WHERE method = ? ORDER BY local_seq DESC LIMIT 1`, method)!;
      const changes = JSON.parse(op.changes ?? 'null') as RecoveryChange[] | null;
      expect(changes, method).toEqual([{ key: 'body', before: null, after: expected }]);
      expect(enteredValues(method, JSON.parse(op.params) as Record<string, unknown>, { created: false, changes, transactions: op.transactions }).values, method).toEqual({ body: expected });
    }
    await sync(w.a);
    await sync(w.n);
    expect(ROWS(w.p)).toEqual(ROWS(w.a));
    expect(ROWS(w.n)).toEqual(ROWS(w.a));
    const onN = await w.n.call('mailsend.phrase', { projectId: project.id });
    expect(onN).toMatchObject({ project: { body: PROJET, rev: 1, updatedBy: 'Camille' }, workspace: { body: ESPACE, rev: 1, updatedBy: 'Camille' } });
    // Le panneau de N est prérempli de la phrase reçue (même aide que l'écran).
    const prefilled = minutesMailBody(
      { projectName: 'Projet partagé', projectCode: null, meetingTitle: 'Comité 3', version: 2, publishedAt: '2026-11-18', today: '2026-11-20' },
      { project: onN.project!.body, workspace: onN.workspace.body },
    );
    expect(prefilled).toBe('Bonjour à l’équipe Projet partagé,\n\nVoici le compte rendu « Comité 3 » (version 2 publiée le 18/11/2026).');

    // Concurrence : A et N règlent la phrase du projet depuis la même révision ; A arrive d'abord au point, N est refusé.
    await w.a.call('mailsend.setProjectPhrase', { projectId: project.id, body: 'Phrase de A : {{reunion}}', rev: 1 });
    await w.n.call('mailsend.setProjectPhrase', { projectId: project.id, body: 'Phrase de N : {{reunion}}', rev: 1 });
    await sync(w.a);
    const runN = await w.n.call('sync.syncNow');
    expect(runN).toMatchObject({ ok: true, refused: 1 });
    expect(failedHere(w.p)).toEqual([]);
    expect(ROWS(w.p).find((r) => r.project_id === project.id)).toMatchObject({ body: 'Phrase de A : {{reunion}}', rev: 2, updated_by: 'Camille' });
    expect(ROWS(w.a)).toEqual(ROWS(w.p));

    // LIMITE CONSTATÉE (règle commune des écritures non retenues, comme BAO-2) : N garde sa propre phrase tant que la personne
    // n'agit pas ; l'opération reçue de A n'y est pas appliquée (« reçue non appliquée ici »), son écriture est dite refusée.
    expect(runN).toMatchObject({ receivedFailed: 1 });
    const refusedOp = w.n.requireSession().db.get<{ state: string }>(`SELECT state FROM sync_ops WHERE method = 'mailsend.setProjectPhrase' ORDER BY rowid DESC LIMIT 1`);
    expect(refusedOp?.state).toBe('refused');
    expect((await w.n.call('mailsend.phrase', { projectId: project.id })).project).toMatchObject({ body: 'Phrase de N : {{reunion}}', rev: 2 });
    // Un geste de N (« Revenir à la phrase de l'espace ») remet les trois postes ensemble.
    await w.n.call('mailsend.setProjectPhrase', { projectId: project.id, body: null, rev: 2 });
    // L'opération de A, non appliquée sur N, reste au relevé de N : seule l'exécution elle-même est contrôlée ici.
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, receivedFailed: 0 });
    await sync(w.a);
    expect((await w.a.call('mailsend.phrase', { projectId: project.id })).project).toMatchObject({ body: null, rev: 3, updatedBy: 'Nina' });
    expect(ROWS(w.a)).toEqual(ROWS(w.p));
    expect(ROWS(w.n)).toEqual(ROWS(w.p));
  }, 240_000);
});

describe('BAO-9 R-2 : export anonymisé et fichier du projet', () => {
  it('export anonymisé : le nom connu et l’adresse de la phrase sont remplacés ; l’export complet les garde (témoin)', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' });
    await a.call('people.add', { name: 'Hugo Lambert' });
    const body = 'Bonjour,\n\nCompte rendu[ « {{reunion}} »] relu par Hugo Lambert (hugo.lambert@exemple.fr).';
    await a.call('mailsend.setProjectPhrase', { projectId: alpha.id, body, rev: 0 });
    await a.call('mailsend.setWorkspacePhrase', { body: 'Questions : Hugo Lambert, hugo.lambert@exemple.fr.', rev: 0 });
    const out = async (anonymize: boolean) => {
      const dest = join(env.root, `export-${anonymize ? 'anonyme' : 'clair'}.json`);
      await a.call('backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
      const raw = readFileSync(dest, 'utf8');
      const doc = JSON.parse(raw) as { tables: { name: string; rows: Record<string, unknown>[] }[] };
      return { raw, rows: doc.tables.find((t) => t.name === 'mailsend_phrases')!.rows };
    };
    const clear = await out(false);
    expect(clear.rows.map((r) => r.body)).toEqual(expect.arrayContaining([body]));
    const anon = await out(true);
    const bodies = anon.rows.map((r) => String(r.body));
    expect(bodies).toHaveLength(2);
    for (const b of bodies) {
      expect(b).not.toContain('Hugo Lambert');
      expect(b).not.toContain('hugo.lambert@exemple.fr');
      expect(b).toMatch(/Personne \d+/);
    }
    expect(bodies.find((b) => b.startsWith('Bonjour'))).toMatch(/^Bonjour,\n\nCompte rendu\[ « \{\{reunion\}\} »\] relu par Personne \d+ \(.+\)\.$/);
    // Rien du nom ni de l'adresse ailleurs dans le fichier anonymisé (événements et leurs changements compris).
    expect(anon.raw).not.toContain('Hugo Lambert');
    expect(anon.raw).not.toContain('hugo.lambert@exemple.fr');
  });

  it('fichier du projet (F1A) : la ligne du projet est reprise, celle de l’espace jamais', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    await a.call('mailsend.setWorkspacePhrase', { body: ESPACE, rev: 0 });
    await a.call('mailsend.setProjectPhrase', { projectId: alpha.id, body: PROJET, rev: 0 });
    await a.call('mailsend.setProjectPhrase', { projectId: beta.id, body: 'Beta {{reunion}}', rev: 0 });
    const collected = collectProject(a.requireSession().db, BACKEND_MODULES, alpha.id);
    const table = collected.tables.find((t) => t.name === 'mailsend_phrases')!;
    const at = (c: string) => table.columns.indexOf(c);
    expect(table.rows.map((r) => [r[at('project_id')], r[at('body')]])).toEqual([[alpha.id, PROJET]]);
  });
});
