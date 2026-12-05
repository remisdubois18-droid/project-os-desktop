/**
 * SEC-4A (UC-06, UC-08 ; passage CH-307) — R2 : un lot d'import n'est montré (`imports.list`, `imports.get`) qu'à un
 * compte qui lit tout le projet sans condition (décision Q1 de la coordination, D-267 au plus strict : fiche du projet
 * et tout élément, ni invitation, ni copie détenue, ni portées « type » couvrantes). Un lot caché répond comme un
 * identifiant inconnu pour ce même compte (code, message, détails). La garde ne vit pas dans la lecture interne : le
 * compte partiel qui importe garde la réponse de son import.
 * Témoins : mode individuel, administrateur, lecteur de tout l'espace, lecteur de tout le projet.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { withRecommendedRisks } from '../../src/core/risks';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const ALL: AccessPermission = { grant: READ, scope: WS };
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const writeType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey } });
const SECRETS = ['SECRET', 'risques-confidentiels.csv', 'actions-confidentielles.csv'];
const leaks = (value: unknown) => SECRETS.filter((s) => JSON.stringify(value).includes(s));
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
    return { resolved: true };
  } catch (e) {
    const err = e as { code?: string; message?: string; details?: unknown };
    return { code: err.code, message: err.message, details: err.details };
  }
};
/** Pose d'une copie partielle détenue par le poste (même forme que `sec-imports-oracle`, `acces-copies`). */
const poseCopie = (app: BackendApp, kind: 'item' | 'project', id: string, document: unknown) =>
  app.requireSession().db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', kind, id, 1, JSON.stringify(document), '2026-10-09T10:00:00Z');
/** Décision « à blanc » de lecture de tout l'espace (`items.get` sans projet) pour le compte de la session. */
const spaceRead = (app: BackendApp): boolean => {
  const s = app.requireSession();
  return s.checkServiceWrite({ operation: { kind: 'import', operationId: 'sonde', accountId: s.actor.id, accountName: s.actor.name }, action: 'update', method: 'items.get', target: { projectId: null } }).allowed;
};

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.sec4a', name: 'Méthode SEC-4A' });
  const def: MethodDefinition = withRecommendedRisks(draft.definition);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: draft.key });
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: draft.key });
  const run = async (file: string, typeKey: string, text: string, projectId = alpha.id) => {
    const sourcePath = join(env.root, file);
    writeFileSync(sourcePath, text);
    const input = { target: { projectId }, sourcePath, typeKey };
    const prev = await app.call('imports.preview', input);
    return app.call('imports.execute', { ...input, fingerprint: prev.fingerprint });
  };
  // Lot de risques, annulé avec un motif libre ; lot d'actions avec une ligne en erreur (ligne sans élément).
  const risks = await run('risques-confidentiels.csv', 'risque', 'Titre\nRisque SECRET-LOT\n');
  await app.call('imports.revert', { id: risks.id, reason: 'Motif SECRET-MOTIF' });
  const actions = await run('actions-confidentielles.csv', 'action', 'Titre;Échéance\nAction SECRET;15/10/2026\nAction SECRET-ERREUR;pas une date\n');
  const decision = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision lue' });
  const views = async () => ({
    list: await app.call('imports.list', { projectId: alpha.id }),
    risks: await app.call('imports.get', { id: risks.id }),
    actions: await app.call('imports.get', { id: actions.id }),
  });
  const individual = await views();
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  /**
   * Réponse d'`imports.get` à cet identifiant, l'identifiant demandé remplacé par « <id> » (le refus « introuvable » du
   * module répète l'identifiant demandé, connu de l'appelant) : deux réponses égales ne disent rien de l'existence du lot.
   */
  const answer = async (id: string) => JSON.parse(JSON.stringify(await failure(app.call('imports.get', { id }))).replaceAll(id, '<id>')) as { code?: string; message?: string; details?: unknown };
  /** Les lots sont cachés : liste vide, détail refusé comme un identifiant inconnu pour ce même compte, rien du lot. */
  const hidden = async () => {
    const list = await app.call('imports.list', { projectId: alpha.id });
    const unknown = await answer(newId());
    const got = [await answer(risks.id), await answer(actions.id)];
    expect(unknown).not.toEqual({ resolved: true });
    expect(leaks([list, got])).toEqual([]);
    for (const x of [risks.id, actions.id, alpha.id]) expect(JSON.stringify(got)).not.toContain(x);
    expect({ list, got }).toEqual({ list: [], got: [unknown, unknown] });
    return unknown;
  };
  return { app, alpha, beta, risks, actions, decision, answer, views, individual, owner, member, hidden, run };
}

describe('SEC-4A R2 : lots d’import montrés seulement à qui lit tout le projet', () => {
  it('sonde de départ : en mode individuel, la liste et le détail portent le nom du fichier, les nombres, le motif et les lignes', async () => {
    const w = await world();
    expect(w.individual.list.map((b) => [b.fileName, b.typeKey, b.counts.created, b.counts.error, b.revertReason])).toEqual([
      ['actions-confidentielles.csv', 'action', 1, 1, null],
      ['risques-confidentiels.csv', 'risque', 1, 0, 'Motif SECRET-MOTIF'],
    ]);
    expect(w.individual.actions.rows.map((r) => [r.outcome, r.itemId !== null, r.title])).toEqual([
      ['created', true, 'Action SECRET'],
      ['error', false, 'Action SECRET-ERREUR'],
    ]);
  }, 120_000);

  it('Dora ne lit que les décisions d’Alpha : aucun lot dans la liste, détail refusé comme un identifiant inconnu', async () => {
    const w = await world();
    await w.member('Dora', [group('projects'), group('imports'), readType('decision')]);
    const unknown = await w.hidden();
    // Réponse d'un identifiant inconnu pour Dora (relevée par l'essai rouge) : « introuvable » du module, sans détails.
    expect(unknown).toEqual({ code: 'NOT_FOUND', message: 'Lot d’import introuvable : <id>' });
  }, 120_000);

  it('Dora importe une décision (mise à jour) : elle reçoit le détail de son import, puis ne revoit pas son lot (liste vide, détail refusé)', async () => {
    const w = await world();
    await w.member('Dora', [group('projects'), group('imports'), group('imports', 'write'), readType('decision'), writeType('decision')]);
    // Compte partiel : l'import ne fait que mettre à jour un élément lu (décisions SEC-1, SEC-3) ; l'écriture est validée
    // avant la réponse, qui passe par la lecture interne du lot (jamais gardée).
    const own = await w.run('decisions-de-dora.csv', 'decision', `Référence;Titre\n${w.decision.ref};Décision de Dora\n`);
    expect([own.fileName, own.createdBy, own.counts.updated, own.rows.map((r) => [r.outcome, r.itemId, r.title])]).toEqual(['decisions-de-dora.csv', 'Dora', 1, [['updated', w.decision.id, 'Décision de Dora']]]);
    expect((await w.app.call('items.get', { id: w.decision.id })).title).toBe('Décision de Dora');
    const unknown = await w.hidden();
    expect(await w.answer(own.id)).toEqual(unknown);
    // Le lot existe bien : l'administrateur le voit, avec son auteur.
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect((await w.app.call('imports.list', { projectId: w.alpha.id })).map((b) => [b.fileName, b.createdBy])[0]).toEqual(['decisions-de-dora.csv', 'Dora']);
  }, 120_000);

  it('rôle de Pia limité au projet Alpha (décisions seulement) : identifiant inconnu refusé par le contrôle d’accès, lot caché refusé à l’identique, trace comprise', async () => {
    const w = await world();
    await w.member('Pia', [group('projects'), group('imports'), readType('decision')], { kind: 'project', projectId: w.alpha.id });
    const denials = () => w.app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'access.denied'");
    const unknownId = newId();
    const before = denials().length;
    const unknown = await w.answer(unknownId);
    // Réponse d'un identifiant inconnu pour Pia (relevée par l'essai) : refus neutre du contrôle d'accès, avant le module.
    expect(unknown).toMatchObject({ code: 'FORBIDDEN', details: { capability: 'imports.get', projectId: null } });
    await w.answer(unknownId);
    const afterUnknown = denials().length;
    expect(await w.hidden()).toEqual(unknown);
    const afterFirst = denials().length;
    await w.answer(w.risks.id);
    await w.answer(w.risks.id);
    // Même trace : un refus inscrit par identifiant demandé, répété ou non ; aucune trace ne nomme le lot ni le projet.
    expect([afterUnknown - before, denials().length - afterFirst]).toEqual([1, 0]);
    const text = JSON.stringify(denials());
    for (const x of [w.risks.id, w.actions.id, w.alpha.id]) expect(text).not.toContain(x);
  }, 120_000);

  it('portées « type » couvrant tous les types (Tom) : lots d’Alpha cachés ; lecteur de tout Beta seulement (Bea) : refusé en amont', async () => {
    const w = await world();
    const types = (await w.app.call('methods.get', { key: 'test.sec4a', version: w.alpha.methodVersion })).definition.objectTypes.map((t) => t.key);
    expect(types).toEqual(expect.arrayContaining(['action', 'decision', 'reunion', 'risque']));
    await w.member('Tom', [group('projects'), group('imports'), ...types.map(readType)]);
    // Tom lit bien chaque élément des lots.
    for (const r of w.individual.actions.rows) if (r.itemId) expect((await w.app.call('items.get', { id: r.itemId })).title).toBe('Action SECRET');
    await w.hidden();
    // Bea lit tout Beta seulement : refusée avant le module par le contrôle d'accès (inchangé), rien d'Alpha ni du lot.
    await w.member('Bea', [ALL], { kind: 'project', projectId: w.beta.id });
    const bea = [await failure(w.app.call('imports.list', { projectId: w.alpha.id })), await w.answer(w.risks.id), await w.answer(w.actions.id)];
    expect(bea.map((x) => x.code)).toEqual(['FORBIDDEN', 'FORBIDDEN', 'FORBIDDEN']);
    expect(leaks(bea)).toEqual([]);
    expect(await w.app.call('imports.list', { projectId: w.beta.id })).toEqual([]);
  }, 120_000);

  it('copie partielle détenue par le poste : elle accorde la cible d’espace à Dora, les lots restent cachés', async () => {
    const w = await world();
    await w.member('Dora', [group('projects'), group('imports'), readType('decision')]);
    const before = spaceRead(w.app);
    poseCopie(w.app, 'project', 'p-copie', { projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } });
    poseCopie(w.app, 'item', 'itm-c1', { id: 'itm-c1', projectId: 'p-copie', ref: 'C-1', typeKey: 'action', title: 'Objet copié', fields: {}, rev: 1, updatedAt: '2026-10-09T08:00:00Z' });
    expect({ before, withCopy: spaceRead(w.app) }).toEqual({ before: false, withCopy: true });
    await w.hidden();
  }, 120_000);

  it('témoins : administrateur, lecteur de tout l’espace et lecteur de tout Alpha reçoivent la réponse du mode individuel', async () => {
    const w = await world();
    expect(await w.views()).toEqual(w.individual);
    await w.member('Lou', [{ grant: { kind: 'all' }, scope: WS }]);
    expect(JSON.stringify(await w.views())).toBe(JSON.stringify(w.individual));
    // Lecteurs sans écriture : seuls les motifs d'annulation, calculés pour le compte, diffèrent (le reste, octet pour octet).
    const sansMotifs = (v: Awaited<ReturnType<typeof w.views>>) =>
      JSON.stringify({ list: v.list.map((b) => ({ ...b, revertible: null })), risks: { ...v.risks, revertible: null }, actions: { ...v.actions, revertible: null } });
    await w.member('Léa', [ALL]);
    expect(sansMotifs(await w.views())).toBe(sansMotifs(w.individual));
    await w.member('Paul', [ALL], { kind: 'project', projectId: w.alpha.id });
    expect(sansMotifs(await w.views())).toBe(sansMotifs(w.individual));
    // Identifiant inconnu : la réponse du module pour qui lit tout l'espace.
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const id = newId();
    expect(await failure(w.app.call('imports.get', { id }))).toMatchObject({ code: 'NOT_FOUND', message: `Lot d’import introuvable : ${id}` });
  }, 120_000);
});
