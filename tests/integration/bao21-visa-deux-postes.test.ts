/**
 * BAO-21, étape 3 (UC-36, UC-42) : circuit de visa d'un document sur deux postes et un point réels, en processus (forme de
 * `d2b-commentaires-deux-postes`). Postes : A (Paul, qui ouvre), N (Lucie, relectrice), point réel ; Marc a un compte sans poste.
 *
 * Preuves : un circuit et ses visas arrivent à l'identique partout, au nom de leur auteur ; opérations **forgées** refusées au
 * point et jamais distribuées (visa et changement par un autre compte, relecteur substitué, visa reçu pour un relecteur qui a un
 * compte ou pour un homonyme d'un compte actif, `documentId` d'un autre projet, changement sans cause, refus sans motif, changement
 * sur un circuit clos) ; **rejeu d'une opération reçue** (`capture.replay`, source `received`) : la garde par identifiant et la
 * garde du circuit clos y jouent encore, les contrôles d'usage n'y jouent plus ; l'état du document est le même partout à la fin.
 * Les lignes sont comparées sans leurs colonnes d'heure.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { newId } from '../../src/core/domain/ids';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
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

const contexts = new Map<BackendApp, Map<string, ModuleContext>>();
function app(name: string): BackendApp {
  const mine = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (mine.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
  const x = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules });
  contexts.set(x, mine);
  return x;
}

const q = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const failedHere = (x: BackendApp) => q<{ method: string; error: string }>(x, `SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
/** Lignes du circuit sans leurs colonnes d'heure. */
const CIRCUITS = (x: BackendApp) => q(x, 'SELECT id, project_id, document_id, version_id, version, due_on, state, created_by_actor_id, ended_by_actor_id, rev FROM doc_review_circuits ORDER BY id');
const REVIEWERS = (x: BackendApp) =>
  q<{ id: string; reviewer_name: string; verdict: string | null; reason: string | null }>(
    x,
    'SELECT id, circuit_id, project_id, position, reviewer_account_id, reviewer_name, verdict, reason, change_cause, source, inscribed, given_by_actor_id FROM doc_review_reviewers ORDER BY circuit_id, position',
  );
const EVENTS = (x: BackendApp) =>
  q<{ entity_id: string; action: string; actor_id: string; actor_name: string; data: string }>(x, `SELECT entity_id, action, actor_id, actor_name, data FROM events WHERE entity_kind = 'document_review' ORDER BY at, action`).map((e) => ({ ...e, data: JSON.parse(e.data) as unknown }));

async function world() {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: noteMethod() });
  const paul = (await a.call('access.enableTeam', { confirm: true, accountName: 'Paul' })).currentAccount!;
  const lucie = await a.call('access.createAccount', { name: 'Lucie' });
  const marc = await a.call('access.createAccount', { name: 'Marc' });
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
  const paulToken = (await a.call('sync.issueAccountToken', { accountId: paul.id, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token: paulToken });
  await a.call('sync.register');
  const lucieToken = (await a.call('sync.issueAccountToken', { accountId: lucie.id, bootstrapToken: BOOT })).token;
  const n = app('N');
  await n.call('sync.join', { url, profile: 'poste', token: lucieToken, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: lucie.id });
  const project = await a.call('projects.create', { name: 'Projet partagé', code: 'PAR', methodKey: NOTE_METHOD_KEY });
  const hidden = await a.call('projects.create', { name: 'Projet de Paul', code: 'PAU', methodKey: NOTE_METHOD_KEY });
  await a.call('access.shareProject', { projectId: project.id, accountId: lucie.id, level: 'write' });
  await a.call('access.shareProject', { projectId: project.id, accountId: marc.id, level: 'write' });
  const doc = await a.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(root, 'Cahier.docx')), title: 'Cahier des charges' });
  const second = await a.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(root, 'Annexe.docx')), title: 'Annexe' });
  const secret = await a.call('documents.importFile', { projectId: hidden.id, typeKey: 'note', sourcePath: writeDocx(join(root, 'Secret.docx')), title: 'Document de Paul' });
  const sync = async (x: BackendApp) => {
    const run = await x.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(failedHere(x)).toEqual([]);
  };
  const settle = async () => {
    for (let i = 0; i < 3; i++) for (const x of [a, n]) await sync(x);
  };
  await settle();
  expect(q(n, 'SELECT id FROM items WHERE id = ?', doc.item.id)).toHaveLength(1);
  expect(q(n, 'SELECT id FROM items WHERE id = ?', secret.item.id)).toHaveLength(0);
  return { a, n, p, paul, lucie, marc, project, hidden, doc, second, secret, settle };
}

type World = Awaited<ReturnType<typeof world>>;
const identical = (w: World) => {
  const circuits = CIRCUITS(w.p);
  const reviewers = REVIEWERS(w.p);
  for (const x of [w.a, w.n]) {
    expect(CIRCUITS(x)).toEqual(circuits);
    expect(REVIEWERS(x)).toEqual(reviewers);
  }
  return { circuits, reviewers };
};

interface OpRow { id: string; method: string; params: string | null; created_ids: string }
const opsOf = (x: BackendApp, method: string) => q<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);
/** Opération forgée : copie d'une opération réelle de ce poste (même compte), autre méthode, autres paramètres. */
function forge(x: BackendApp, from: OpRow, id: string, method: string, params: unknown, createdIds: string[] = []): void {
  x.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, ?, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id, method, JSON.stringify(params), JSON.stringify(createdIds), from.id,
  );
}
const stateOf = (x: BackendApp, id: string) => {
  const r = q<{ state: string; error: string | null }>(x, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
  return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string }) : undefined } : undefined;
};

describe('circuit de visa sur deux postes et un point', () => {
  it('le circuit ouvert par Paul et le visa de Lucie arrivent à l’identique partout, au nom de leur auteur ; le document ne change pas', async () => {
    const w = await world();
    const before = await w.a.call('items.get', { id: w.doc.item.id });
    const opened = await w.a.call('docReview.open', {
      documentId: w.doc.item.id,
      versionId: w.doc.versions[0]!.id,
      version: 1,
      reviewers: [{ accountId: w.lucie.id, name: 'Lucie' }, { accountId: w.marc.id, name: 'Marc' }, { accountId: null, name: 'Maître Durand' }],
      dueOn: '2027-03-12',
    });
    const circuit = opened.circuits[0]!;
    await w.settle();
    expect(identical(w).circuits).toHaveLength(1);
    // Lucie lit la demande sur son poste et pose son visa elle-même.
    const onN = await w.n.call('docReview.list', { documentId: w.doc.item.id });
    expect(onN.circuits[0]).toMatchObject({ id: circuit.id, version: 1, state: 'open', openedByName: 'Paul' });
    expect(onN.circuits[0]!.reviewers.map((r) => [r.id, r.name, r.canGive])).toEqual(circuit.reviewers.map((r) => [r.id, r.name, r.name === 'Lucie']));
    await w.n.call('docReview.giveVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable_with_reserves', reason: 'Chapitre 3 à préciser' });
    await w.n.call('docReview.changeVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable', cause: 'Précision reçue par courriel' });
    await w.a.call('docReview.inscribeVisa', { reviewerId: circuit.reviewers[2]!.id, verdict: 'unfavorable', reason: 'Clause 4 refusée', source: 'courriel du 3 mars' });
    await w.settle();
    const { reviewers } = identical(w);
    expect(reviewers.map((r) => [r.reviewer_name, r.verdict, r.reason])).toEqual([['Lucie', 'favorable', null], ['Marc', null, null], ['Maître Durand', 'unfavorable', 'Clause 4 refusée']]);
    // L'historique est reproduit sur chaque poste au nom de l'auteur du geste, rattaché au document.
    for (const x of [w.a, w.n, w.p]) {
      const events = EVENTS(x);
      expect(new Set(events.map((e) => e.entity_id))).toEqual(new Set([w.doc.item.id]));
      expect(events.map((e) => [e.action, e.actor_id, e.actor_name]).sort()).toEqual(
        [
          ['docReview.opened', w.paul.id, 'Paul'],
          ['docReview.visaGiven', w.lucie.id, 'Lucie'],
          ['docReview.visaChanged', w.lucie.id, 'Lucie'],
          ['docReview.visaInscribed', w.paul.id, 'Paul'],
        ].sort(),
      );
      expect(events.find((e) => e.action === 'docReview.visaChanged')!.data).toMatchObject({ verdict: 'favorable', before: { verdict: 'favorable_with_reserves', reason: 'Chapitre 3 à préciser' }, cause: 'Précision reçue par courriel' });
    }
    await w.a.call('docReview.close', { circuitId: circuit.id });
    await w.settle();
    expect(identical(w).circuits[0]).toMatchObject({ state: 'closed', ended_by_actor_id: w.paul.id, rev: 2 });
    // Aucune transition, nulle part : même état, même révision qu'avant le circuit.
    for (const x of [w.a, w.n, w.p]) {
      expect(q(x, 'SELECT state, rev FROM items WHERE id = ?', w.doc.item.id)).toEqual([{ state: before.state, rev: before.rev }]);
      expect(failedHere(x)).toEqual([]);
    }
  }, 240_000);

  it('opérations forgées : refusées au point, jamais distribuées, rien d’écrit nulle part', async () => {
    const w = await world();
    const v1 = w.doc.versions[0]!;
    const circuit = (await w.a.call('docReview.open', { documentId: w.doc.item.id, versionId: v1.id, version: 1, reviewers: [{ accountId: w.lucie.id, name: 'Lucie' }, { accountId: w.marc.id, name: 'Marc' }, { accountId: null, name: 'Maître Durand' }] })).circuits[0]!;
    const [rLucie, rMarc, rDurand] = circuit.reviewers;
    await w.a.call('docReview.inscribeVisa', { reviewerId: rDurand!.id, verdict: 'favorable', source: 'courriel du 3 mars' });
    await w.settle();
    await w.n.call('docReview.giveVisa', { reviewerId: rLucie!.id, verdict: 'favorable' });
    await w.settle();
    const lucieOp = opsOf(w.n, 'docReview.giveVisa').at(-1)!;
    const paulOp = opsOf(w.a, 'docReview.open').at(-1)!;
    const before = identical(w);

    // Sous le compte de Lucie (le point rejoue sous le compte de l'opération).
    forge(w.n, lucieOp, 'f-visa-d-un-autre', 'docReview.giveVisa', { reviewerId: rMarc!.id, verdict: 'unfavorable', reason: 'PIRATE visa de Marc' });
    forge(w.n, lucieOp, 'f-changement-d-un-autre', 'docReview.changeVisa', { reviewerId: rDurand!.id, verdict: 'unfavorable', reason: 'PIRATE changement', cause: 'PIRATE cause' });
    forge(w.n, lucieOp, 'f-recu-avec-compte', 'docReview.inscribeVisa', { reviewerId: rMarc!.id, verdict: 'favorable', source: 'PIRATE source' });
    forge(w.n, lucieOp, 'f-recu-par-un-autre', 'docReview.inscribeVisa', { reviewerId: rDurand!.id, verdict: 'unfavorable', reason: 'PIRATE', source: 'PIRATE source' });
    forge(w.n, lucieOp, 'f-autre-projet', 'docReview.open', { documentId: w.secret.item.id, versionId: w.secret.versions[0]!.id, version: 1, reviewers: [{ accountId: w.lucie.id, name: 'Lucie' }] }, [newId(), newId()]);
    forge(w.n, lucieOp, 'f-sans-cause', 'docReview.changeVisa', { reviewerId: rLucie!.id, verdict: 'unfavorable', reason: 'PIRATE sans cause', cause: '   ' });
    forge(w.n, lucieOp, 'f-refus-sans-motif', 'docReview.changeVisa', { reviewerId: rLucie!.id, verdict: 'unfavorable', cause: 'PIRATE cause seule' });
    // Sous le compte de Paul (l'ouvreur) : il n'inscrit pas le visa d'un relecteur qui a un compte ; relecteurs fautifs à l'ouverture.
    forge(w.a, paulOp, 'f-ouvreur-inscrit-compte', 'docReview.inscribeVisa', { reviewerId: rMarc!.id, verdict: 'favorable', source: 'PIRATE il me l’a dit' });
    forge(w.a, paulOp, 'f-ouvreur-pose', 'docReview.giveVisa', { reviewerId: rMarc!.id, verdict: 'favorable' });
    const v2 = w.second.versions[0]!;
    forge(w.a, paulOp, 'f-homonyme', 'docReview.open', { documentId: w.second.item.id, versionId: v2.id, version: 1, reviewers: [{ accountId: null, name: 'Lucie' }] }, [newId(), newId()]);
    forge(w.a, paulOp, 'f-libelle-substitue', 'docReview.open', { documentId: w.second.item.id, versionId: v2.id, version: 1, reviewers: [{ accountId: w.lucie.id, name: 'Marc' }] }, [newId(), newId()]);
    forge(w.a, paulOp, 'f-version-inconnue', 'docReview.open', { documentId: w.second.item.id, versionId: v1.id, version: 1, reviewers: [{ accountId: w.lucie.id, name: 'Lucie' }] }, [newId(), newId()]);
    forge(w.a, paulOp, 'f-second-circuit', 'docReview.open', { documentId: w.doc.item.id, versionId: v1.id, version: 1, reviewers: [{ accountId: w.marc.id, name: 'Marc' }] }, [newId(), newId()]);
    await w.n.call('sync.syncNow');
    await w.a.call('sync.syncNow');
    await w.settle();

    expect(stateOf(w.n, 'f-visa-d-un-autre')).toMatchObject({ state: 'refused', error: { code: 'FORBIDDEN' } });
    expect(stateOf(w.n, 'f-changement-d-un-autre')).toMatchObject({ state: 'refused', error: { code: 'FORBIDDEN' } });
    expect(stateOf(w.n, 'f-recu-avec-compte')).toMatchObject({ state: 'refused', error: { code: 'FORBIDDEN' } });
    expect(stateOf(w.n, 'f-recu-par-un-autre')).toMatchObject({ state: 'refused', error: { code: 'FORBIDDEN' } });
    expect(stateOf(w.n, 'f-autre-projet')).toMatchObject({ state: 'refused', error: { code: 'FORBIDDEN' } });
    expect(stateOf(w.n, 'f-sans-cause')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(stateOf(w.n, 'f-refus-sans-motif')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(stateOf(w.a, 'f-ouvreur-inscrit-compte')).toMatchObject({ state: 'refused', error: { code: 'FORBIDDEN' } });
    expect(stateOf(w.a, 'f-ouvreur-pose')).toMatchObject({ state: 'refused', error: { code: 'FORBIDDEN' } });
    expect(stateOf(w.a, 'f-homonyme')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(stateOf(w.a, 'f-libelle-substitue')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(stateOf(w.a, 'f-version-inconnue')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(stateOf(w.a, 'f-second-circuit')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    // Rien n'a changé, sur aucun poste ni au point ; aucun mot forgé n'y est.
    expect(identical(w)).toEqual(before);
    for (const x of [w.a, w.n, w.p]) {
      expect(JSON.stringify([CIRCUITS(x), REVIEWERS(x), EVENTS(x)])).not.toContain('PIRATE');
      expect(q(x, 'SELECT id FROM doc_review_circuits WHERE document_id IN (?, ?)', w.second.item.id, w.secret.item.id)).toEqual([]);
    }

    // S3a-1b : depuis la bascule, une Modification ne retire plus un circuit (`docReview.withdraw`) ; Lucie reçoit « Partage : Suppression » pour que la garde
    // du circuit clos (`IMMUTABLE`) réponde, et non le droit (`FORBIDDEN`). Donnée ici, après les refus `FORBIDDEN` ci-dessus, et reçue avant le forgeage.
    await w.a.call('access.assign', { accountId: w.lucie.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: w.project.id } });
    await w.settle();
    // Circuit clos : un changement forgé du relecteur lui-même est refusé au point (garde, toujours).
    await w.a.call('docReview.close', { circuitId: circuit.id });
    await w.settle();
    forge(w.n, lucieOp, 'f-apres-cloture', 'docReview.changeVisa', { reviewerId: rLucie!.id, verdict: 'unfavorable', reason: 'PIRATE après clôture', cause: 'PIRATE trop tard' });
    forge(w.n, lucieOp, 'f-fin-apres-cloture', 'docReview.withdraw', { circuitId: circuit.id });
    await w.n.call('sync.syncNow');
    await w.settle();
    expect(stateOf(w.n, 'f-apres-cloture')).toMatchObject({ state: 'refused', error: { code: 'IMMUTABLE' } });
    expect(stateOf(w.n, 'f-fin-apres-cloture')).toMatchObject({ state: 'refused', error: { code: 'IMMUTABLE' } });
    const end = identical(w);
    expect(end.circuits[0]).toMatchObject({ state: 'closed' });
    expect(end.reviewers.map((r) => [r.reviewer_name, r.verdict])).toEqual([['Lucie', 'favorable'], ['Marc', null], ['Maître Durand', 'favorable']]);
    for (const x of [w.a, w.n, w.p]) expect(JSON.stringify([REVIEWERS(x), EVENTS(x)])).not.toContain('PIRATE');
  }, 240_000);
});

describe('rejeu d’une opération reçue (`capture.replay`, source `received`)', () => {
  it('la garde par identifiant et le circuit clos sont rejoués ; les contrôles d’usage ne le sont plus', async () => {
    const w = await world();
    const replay = (method: string, params: unknown, account: { id: string; name: string }, createdIds: string[] = []) =>
      contexts.get(w.a)!.get('sync')!.capture.replay({ id: newId(), method, params, createdIds, accountId: account.id, accountName: account.name, source: 'received' });
    const circuit = (await w.a.call('docReview.open', { documentId: w.doc.item.id, versionId: w.doc.versions[0]!.id, version: 1, reviewers: [{ accountId: w.lucie.id, name: 'Lucie' }, { accountId: w.marc.id, name: 'Marc' }, { accountId: null, name: 'Maître Durand' }] })).circuits[0]!;
    const [rLucie, rMarc, rDurand] = circuit.reviewers;
    // Un autre compte que le relecteur nommé : refusé au rejeu aussi (sans cette garde, un poste appliquerait le visa d'un autre).
    expect(await replay('docReview.giveVisa', { reviewerId: rLucie!.id, verdict: 'favorable' }, w.marc)).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(await replay('docReview.giveVisa', { reviewerId: rLucie!.id, verdict: 'favorable' }, w.paul)).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(await replay('docReview.inscribeVisa', { reviewerId: rMarc!.id, verdict: 'favorable', source: 'x' }, w.paul)).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(await replay('docReview.inscribeVisa', { reviewerId: rDurand!.id, verdict: 'favorable', source: 'x' }, w.lucie)).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(REVIEWERS(w.a).map((r) => r.verdict)).toEqual([null, null, null]);
    // Le relecteur nommé : appliqué, au nom de son compte. Un refus sans motif reçu du point (qui l'a accepté) n'est pas rejugé ici.
    expect(await replay('docReview.giveVisa', { reviewerId: rLucie!.id, verdict: 'unfavorable' }, w.lucie)).toMatchObject({ ok: true });
    expect(REVIEWERS(w.a)[0]).toMatchObject({ verdict: 'unfavorable', reason: null, given_by_actor_id: w.lucie.id });
    expect(await replay('docReview.changeVisa', { reviewerId: rLucie!.id, verdict: 'favorable', cause: 'Changement reçu' }, w.marc)).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(await replay('docReview.changeVisa', { reviewerId: rLucie!.id, verdict: 'favorable', cause: 'Changement reçu' }, w.lucie)).toMatchObject({ ok: true });
    expect(REVIEWERS(w.a)[0]).toMatchObject({ verdict: 'favorable', change_cause: 'Changement reçu' });
    // Circuit clos : plus rien ne change, même reçu.
    expect(await replay('docReview.close', { circuitId: circuit.id }, w.paul)).toMatchObject({ ok: true });
    expect(await replay('docReview.changeVisa', { reviewerId: rLucie!.id, verdict: 'unfavorable', reason: 'Trop tard', cause: 'Après clôture' }, w.lucie)).toMatchObject({ ok: false, error: { code: 'IMMUTABLE' } });
    expect(await replay('docReview.giveVisa', { reviewerId: rMarc!.id, verdict: 'favorable' }, w.marc)).toMatchObject({ ok: false, error: { code: 'IMMUTABLE' } });
    expect(await replay('docReview.withdraw', { circuitId: circuit.id }, w.paul)).toMatchObject({ ok: false, error: { code: 'IMMUTABLE' } });
    expect(REVIEWERS(w.a).map((r) => r.verdict)).toEqual(['favorable', null, null]);
    // Ouverture reçue : appliquée telle quelle avec les identifiants imposés (le point a déjà contrôlé la version et les relecteurs).
    const ids = [newId(), newId()];
    expect(await replay('docReview.open', { documentId: w.second.item.id, versionId: 'version-vue-par-le-point', version: 4, reviewers: [{ accountId: w.marc.id, name: 'Marc' }] }, w.paul, ids)).toMatchObject({ ok: true });
    expect(q(w.a, 'SELECT id, version, state, created_by_actor_id FROM doc_review_circuits WHERE document_id = ?', w.second.item.id)).toEqual([{ id: ids[0], version: 4, state: 'open', created_by_actor_id: w.paul.id }]);
    expect(q(w.a, 'SELECT id, reviewer_account_id FROM doc_review_reviewers WHERE circuit_id = ?', ids[0])).toEqual([{ id: ids[1], reviewer_account_id: w.marc.id }]);
  }, 240_000);
});
