/**
 * Chantier `fuites-historique-listes`, troisième tour (sécurité ; UC-08, UC-20, UC-21, UC-29, UC-36) — constats de la
 * relecture du second tour :
 * - S-A : `finance.workload` et `portfolio.workload` rendaient le nom des ressources (valeur du champ ressource) et les
 *   charges des objets que le compte ne lit pas, et les alertes de surcharge les portaient. Exigence : ressources,
 *   périodes, charges, totaux, surcharges et alertes ne viennent que des objets lus — la réponse ne change pas quand on
 *   supprime les objets illisibles (aucun oracle : un total qui trahit un objet caché en est un) ;
 * - S-B : `projects.columnValues` (utilisé par `documents.exportView`) rendait la valeur d'une colonne de module
 *   (`risks.level`, `documents.review`) d'un objet illisible, par son identifiant. Exigence : seules les cases des
 *   objets lus ;
 * - balayage final : `connectors.analyse`, `connectors.getSync` (et `connectors.apply`, `connectors.run`, mêmes
 *   lignes) rendaient les lignes d'une synchronisation de tableur liées à un objet illisible — référence, titre,
 *   valeurs du projet et du fichier. Exigence : ces lignes sont retirées (comme une entrée de `documents.list`) ; une
 *   ligne sans objet (nouvelle dans le fichier) est le contenu du fichier, gardée ; un avertissement qui cite une ligne
 *   retirée est remplacé par un avertissement neutre. Comptes de la synchronisation : agrégats (limite écrite, D9).
 * Non-régression : administrateur, lecteur de tout l'espace et lecteur de chaque type d'objet reçoivent exactement la
 * réponse du mode individuel (`toEqual`).
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { Actor } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { withRecommendedFinance } from '../../src/core/finance';
import { withRecommendedRisks } from '../../src/core/risks';
import { editDocx, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => vi.useRealTimers()); // R5-D1 (a), BAO-4 relance 6 : horloge rendue après chaque essai.
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const ALL: AccessPermission = { grant: READ, scope: WS };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();

/** Compte créé par l'administrateur, avec un rôle à ces permissions sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}
const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};
async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}
/** Méthode simple avec les risques et le budget recommandés (charge : type « action », champ « charge », jours, semaine). */
async function moduleMethod(app: BackendApp): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.modules', name: 'Méthode de test des modules' });
  const def: MethodDefinition = withRecommendedFinance(withRecommendedRisks(draft.definition));
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return draft.key;
}
const TYPES = ['action', 'decision', 'ligne_budgetaire', 'reunion', 'risque'];

/* ------------------------------------------------------------------ Charge (S-A) */

describe('charge du projet et charge partagée : ressources et charges des seuls objets lus (S-A)', () => {
  const SECRETS = ['SECRET-RESP', 'SECRET-RESP2', 'SECRET-A', 'SECRET-B', 'SECRET-C'];

  async function workloadSetup() {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: await moduleMethod(app) });
    // Dan : une action lue (1 j) et une action cachée (3 j) la même semaine ; capacité 2 j : surcharge du seul fait de
    // l'action cachée. Une ressource cachée planifiée plus tard (étend les périodes), une ressource cachée sans date.
    const lue = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lue', fields: { responsable: 'Dan', charge: 1, debut: '2026-10-05', echeance: '2026-10-09' } });
    const hidden = [
      await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-A', fields: { responsable: 'Dan', charge: 3, debut: '2026-10-05', echeance: '2026-10-09' } }),
      await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-B', fields: { responsable: 'SECRET-RESP', charge: 3, debut: '2026-11-02', echeance: '2026-11-06' } }),
      await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-C', fields: { responsable: 'SECRET-RESP2', charge: 2 } }),
    ];
    // Capacités saisies (données du module, pas d'un objet) : Dan, et Eve sans aucune charge.
    await app.call('finance.setCapacity', { projectId: p.id, resource: 'Dan', capacity: 2 });
    await app.call('finance.setCapacity', { projectId: p.id, resource: 'Eve', capacity: 5 });
    await app.call('portfolio.setCapacity', { resource: 'Dan', unit: 'j', period: 'week', capacity: 2 });
    const views = async () => ({ finance: await app.call('finance.workload', { projectId: p.id }), shared: await app.call('portfolio.workload', { period: 'week' }) });
    const individual = await views();
    return { app, p, lue, hidden, views, individual };
  }

  it('lecteur de la charge qui ne lit qu’une action : ni nom, ni charge, ni période, ni alerte d’un objet illisible ; réponse inchangée quand on les supprime', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const s = await workloadSetup();
    // Sonde de départ : noms des ressources cachées, surcharge de Dan et alertes présentes.
    expect(leaks(s.individual, SECRETS)).toEqual(SECRETS);
    expect(s.individual.finance.alerts.map((a) => a.resource)).toEqual(['Dan']);
    expect(s.individual.shared.alerts.map((a) => a.resource)).toEqual(['Dan']);
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Basile', [group('projects'), group('finance'), group('portfolio'), readObject(s.lue.id)]);
    for (const h of s.hidden) await expect(s.app.call('items.get', { id: h.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await s.views();
    expect(leaks(seen, [...SECRETS, ...s.hidden.map((h) => h.id)])).toEqual([]);
    // Charge du projet : Dan avec la seule action lue, sans surcharge ; Eve (capacité saisie) gardée ; une seule semaine.
    expect(seen.finance.resources.map((r) => [r.resource, r.capacity, r.total, r.unscheduled, r.overloadedPeriods, r.cells.map((c) => [c.period, c.load, c.overload])])).toEqual([
      ['Dan', 2, 1, 0, 0, [[seen.finance.periods[0]!.key, 1, false]]],
      ['Eve', 5, 0, 0, 0, [[seen.finance.periods[0]!.key, 0, false]]],
    ]);
    expect(seen.finance.periods).toHaveLength(1);
    expect(seen.finance.unscheduled).toEqual([]);
    expect(seen.finance.alerts).toEqual([]);
    expect(seen.shared.alerts).toEqual([]);
    expect(seen.shared.groups.flatMap((g) => g.resources.map((r) => [r.resource, r.total]))).toEqual([['Dan', 1]]);
    // Aucun oracle : supprimer les objets illisibles ne change rien à ce que Basile reçoit, et c'est exactement ce que
    // l'administrateur reçoit alors (même règle du module, sur les seuls objets lus).
    await s.app.call('access.selectAccount', { accountId: owner.id });
    for (const h of s.hidden) await s.app.call('items.delete', { id: h.id, rev: h.rev });
    const ownerAfter = await s.views();
    expect(seen).toEqual(ownerAfter);
    await member(s.app, owner.id, 'Basile 2', [group('projects'), group('finance'), group('portfolio'), readObject(s.lue.id)]);
    expect(await s.views()).toEqual(seen);
  }, 60_000);

  it('capacités non appliquées (EC-26) : données du module, gardées pour un lecteur partiel (quatrième tour, mutation X2)', async () => {
    const s = await workloadSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Basile', [group('projects'), group('finance'), readObject(s.lue.id)]);
    // Simulation du filtre sur la charge réelle du projet, avec une capacité saisie dans une autre unité.
    const ignored = [{ resource: 'Zoé', capacity: 5, unit: 'h', period: 'month' as const }];
    const out = accessService(s.app.requireSession()).filterResult('finance.workload', { ...s.individual.finance, ignoredCapacities: ignored }, profileOf(s.app)) as typeof s.individual.finance;
    expect(out.ignoredCapacities).toEqual(ignored);
    expect(leaks(out, SECRETS)).toEqual([]);
  }, 60_000);

  it('charge partagée, deux projets : lecteur de tout Alpha et de rien de Beta — rien de Beta ; Alpha entier (quatrième tour, mutation X3)', async () => {
    // R5-D1 (b), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ; depuis que la
    // charge partagée suit la règle du retard, ses dates passées rendraient l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: await moduleMethod(app) });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'test.modules' });
    await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha', fields: { responsable: 'Dan', charge: 1, debut: '2026-10-05', echeance: '2026-10-09' } });
    await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision Alpha' });
    const hidden = [
      await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action Beta SECRET-Q', fields: { responsable: 'Dan', charge: 3, debut: '2026-10-05', echeance: '2026-10-09' } }),
      await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action Beta SECRET-Q2', fields: { responsable: 'SECRET-QRESP', charge: 2, debut: '2026-10-05', echeance: '2026-10-09' } }),
    ];
    await app.call('portfolio.setCapacity', { resource: 'Dan', unit: 'j', period: 'week', capacity: 2 });
    const shared = () => app.call('portfolio.workload', { period: 'week' });
    const individual = { shared: await shared(), finance: await app.call('finance.workload', { projectId: alpha.id }) };
    expect(leaks(individual.shared, ['SECRET-Q', 'SECRET-QRESP'])).toEqual(['SECRET-Q', 'SECRET-QRESP']);
    expect(individual.shared.alerts.map((a) => a.resource)).toEqual(['Dan']);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Eva : lecture sans condition sur le seul projet Alpha (attribution de portée projet), groupe du portefeuille sur
    // l'espace.
    const eva = await app.call('access.createAccount', { name: 'Eva' });
    const onAlpha = await app.call('access.createRole', { name: 'Lecture d’Alpha', permissions: [group('finance'), ALL] });
    await app.call('access.assign', { accountId: eva.id, roleId: onAlpha.id, scope: { kind: 'project', projectId: alpha.id } });
    const onWs = await app.call('access.createRole', { name: 'Portefeuille', permissions: [group('portfolio')] });
    await app.call('access.assign', { accountId: eva.id, roleId: onWs.id, scope: WS });
    await app.call('access.selectAccount', { accountId: eva.id });
    for (const h of hidden) await expect(app.call('items.get', { id: h.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await shared();
    expect(leaks(seen, ['SECRET-Q', 'SECRET-QRESP', ...hidden.map((h) => h.id)])).toEqual([]);
    expect(seen.groups.flatMap((g) => g.resources.map((r) => [r.resource, r.total]))).toEqual([['Dan', 1]]);
    expect(seen.alerts).toEqual([]);
    // Projet Alpha lu en entier : sa charge est celle du module.
    expect(await app.call('finance.workload', { projectId: alpha.id })).toEqual(individual.finance);
    // Relecture SEC-2a (AC-3, A2) : le recalcul du filtre d'accès (`sharedWorkloadOfReadItems`) reste éprouvé seul
    // (mutation X3), par un appel direct sur la charge partagée du module **non** réduite (Alpha et Beta, objets de Beta
    // compris) : rien de Beta, Dan à 1 j, aucune surcharge.
    const filtered = accessService(app.requireSession()).filterResult('portfolio.workload', individual.shared, profileOf(app)) as typeof individual.shared;
    expect(leaks(filtered, ['SECRET-Q', 'SECRET-QRESP', ...hidden.map((h) => h.id)])).toEqual([]);
    expect(filtered.groups.flatMap((g) => g.resources.map((r) => [r.resource, r.total]))).toEqual([['Dan', 1]]);
    expect(filtered.alerts).toEqual([]);
    // Aucun oracle : c'est la charge partagée de l'administrateur une fois les objets de Beta supprimés et Beta clôturé
    // (SEC-2a, REV-PI-2 : Beta, absent de la liste des projets d'Eva, n'est plus une ligne de sa charge partagée).
    expect(seen.projects.map((p) => p.projectName)).toEqual(['Alpha']);
    await app.call('access.selectAccount', { accountId: owner.id });
    for (const h of hidden) await app.call('items.delete', { id: h.id, rev: h.rev });
    await app.call('projects.close', { id: beta.id, rev: (await app.call('projects.get', { id: beta.id })).project.rev, kind: 'approved', comment: 'Essai.' });
    expect(await shared()).toEqual(seen);
  }, 60_000);

  it('mode individuel, administrateur, lecteur de tout l’espace et lecteur de chaque type : charge inchangée', async () => {
    const s = await workloadSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await s.views()).toEqual(s.individual);
    await member(s.app, owner.id, 'Lou', [ALL]);
    expect(await s.views()).toEqual(s.individual);
    await member(s.app, owner.id, 'Tom', [group('projects'), group('finance'), group('portfolio'), ...TYPES.map(readType)]);
    expect(await s.views()).toEqual(s.individual);
  }, 60_000);
});

/* ------------------------------------------------------------------ Colonnes calculées (S-B) */

describe('projects.columnValues : cases des seuls objets lus (S-B)', () => {
  it('risks.level : niveau d’un risque illisible retiré ; risque lu gardé ; lecteur de tout : inchangé', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: await moduleMethod(app) });
    const secret = await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: 'Risque caché', fields: { probabilite: 'probable', impact: 'fort' } });
    const visible = await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: 'Risque lu', fields: { probabilite: 'rare', impact: 'faible' } });
    const columns = () => app.call('projects.columnValues', { projectId: p.id, keys: ['risks.level'] });
    const individual = await columns();
    // Sonde de départ : une case par risque.
    expect(Object.keys(individual['risks.level']!).sort()).toEqual([secret.id, visible.id].sort());
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await columns()).toEqual(individual);
    await member(app, owner.id, 'Basile', [group('projects'), group('risks'), readType('action'), readObject(visible.id)]);
    await expect(app.call('items.get', { id: secret.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await columns();
    expect(seen).toEqual({ 'risks.level': { [visible.id]: individual['risks.level']![visible.id] } });
    await member(app, owner.id, 'Lou', [ALL]);
    expect(await columns()).toEqual(individual);
    await member(app, owner.id, 'Tom', [group('projects'), group('risks'), ...TYPES.map(readType)]);
    expect(await columns()).toEqual(individual);
  }, 60_000);

  it('documents.review : signal d’un document illisible retiré ; lecteur du type documentaire : inchangé', async () => {
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const p = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Objectif', responsable: 'Zed' } });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action' });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g = await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'Doc SECRET-DOC' });
    const documentId = g.document.item.id;
    // Fichier de travail modifié hors application : signal « Modifié hors application » du module.
    editDocx(g.document.workingPath!, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Objectif modifié') : x));
    const columns = () => app.call('projects.columnValues', { projectId: p.id, keys: ['documents.review'] });
    const individual = await columns();
    expect(Object.keys(individual['documents.review']!)).toEqual([documentId]);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await columns()).toEqual(individual);
    await member(app, owner.id, 'Basile', [group('projects'), group('documents'), readType('action')]);
    await expect(app.call('items.get', { id: documentId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await columns()).toEqual({ 'documents.review': {} });
    await member(app, owner.id, 'Nina', [group('projects'), readType('note')]);
    expect(await columns()).toEqual(individual);
    await member(app, owner.id, 'Lou', [ALL]);
    expect(await columns()).toEqual(individual);
  }, 60_000);
});

/* ------------------------------------------------------------------ Connecteurs (balayage final) */

describe('connecteur de tableur : lignes des seuls objets lus (balayage final)', () => {
  it('analyse et synchronisation : ni référence, ni titre, ni valeur d’un objet illisible ; ligne nouvelle du fichier gardée ; lecteur de tout : inchangé', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const lue = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lue', fields: { responsable: 'Dan' } });
    const cachee = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-LIEE', fields: { responsable: 'SECRET-RESP' } });
    mkdirSync(join(env.root, 'echange'), { recursive: true });
    const file = join(env.root, 'echange', 'suivi.csv');
    writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre', 'Responsable'], ['', 'Ligne du fichier', 'Eve']]));
    const config: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }, { target: 'field:responsable', column: 'Responsable', master: 'file' }] };
    const conn = await app.call('connectors.create', { projectId: p.id, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: config });
    const first = await app.call('connectors.analyse', { id: conn.id });
    const sync = await app.call('connectors.apply', { id: conn.id, fingerprint: first.fingerprint });
    // Après la première synchronisation : le fichier porte les objets ; un objet caché modifié depuis, pour une ligne
    // avec des changements (valeur du projet).
    await app.call('items.update', { id: cachee.id, rev: cachee.rev, title: 'Action SECRET-LIEE modifiée' });
    // Ligne ajoutée au fichier depuis (sans objet) : contenu du fichier.
    appendFileSync(file, csvLines([['', 'Nouvelle ligne du fichier', 'Eve']]));
    const SECRETS = ['SECRET-LIEE', 'SECRET-RESP', cachee.id];
    const views = async () => ({ analysis: await app.call('connectors.analyse', { id: conn.id }), sync: await app.call('connectors.getSync', { id: sync.id }) });
    const individual = await views();
    // Sonde de départ : l'objet caché est dans l'analyse et dans la synchronisation.
    expect(leaks(individual.analysis.rows, ['SECRET-LIEE', cachee.id])).toEqual(['SECRET-LIEE', cachee.id]);
    expect(leaks(individual.sync.rows, ['SECRET-LIEE', cachee.id])).toEqual(['SECRET-LIEE', cachee.id]);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await views()).toEqual(individual);
    await member(app, owner.id, 'Coline', [group('connectors'), readObject(lue.id)]);
    await expect(app.call('items.get', { id: cachee.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await views();
    expect(leaks(seen, SECRETS)).toEqual([]);
    // Lignes gardées : objet lu, ligne sans objet ; retirées : objet caché, et objet créé par la synchronisation depuis
    // la ligne du fichier (A-3, que Coline ne lit pas).
    const kept = (r: { itemId: string | null }) => r.itemId === null || r.itemId === lue.id;
    expect(individual.analysis.rows.filter((r) => !kept(r)).length).toBe(2);
    // Analyse : calculée pour le compte (ses droits d'écriture décident de l'issue de chaque ligne) — mêmes lignes.
    const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
    expect(ids(seen.analysis.rows)).toEqual(ids(individual.analysis.rows.filter(kept)));
    expect(seen.sync.rows).toEqual(individual.sync.rows.filter(kept));
    expect(seen.analysis.rows.map((r) => [r.itemId, r.kind])).toEqual(expect.arrayContaining([[lue.id, 'linked'], [null, 'new_in_file']]));
    expect(leaks(seen.analysis.rows, ['Nouvelle ligne du fichier'])).toEqual(['Nouvelle ligne du fichier']);
    // Messages du module qui citent une ligne retirée (sa référence comme mot entier, ou son titre) : un seul message
    // neutre ; les autres gardés (simulation du filtre sur la synchronisation réelle, messages posés).
    const hiddenRow = individual.sync.rows.find((r) => r.itemId === cachee.id)!;
    const NEUTRAL = 'Un élément que ce compte ne lit pas est concerné (détail non présenté).';
    const injected = { ...individual.sync, warnings: [`${hiddenRow.ref!} : valeur à vérifier`, 'Avertissement général', `« ${hiddenRow.title} » reprend un ancien titre`, `${hiddenRow.ref!}0 n’est pas cette ligne`], error: `Échec sur ${hiddenRow.ref!}.` };
    const out = accessService(app.requireSession()).filterResult('connectors.getSync', injected, profileOf(app)) as typeof injected;
    expect(out.warnings).toEqual(['Avertissement général', `${hiddenRow.ref!}0 n’est pas cette ligne`, NEUTRAL]);
    expect(out.error).toBe(NEUTRAL);
    // Exécution par la politique (`connectors.run`, quatrième tour, mutation X6) : un motif de ne rien appliquer qui cite
    // une ligne retirée est remplacé par le message neutre ; l'analyse jointe est filtrée comme `connectors.analyse`.
    const run = { applied: false, reasons: [`${hiddenRow.ref!} : opération sensible`, 'Rien à appliquer'], analysis: individual.analysis, sync: null };
    const ran = accessService(app.requireSession()).filterResult('connectors.run', run, profileOf(app)) as typeof run;
    expect(ran.reasons).toEqual(['Rien à appliquer', NEUTRAL]);
    expect(ids(ran.analysis.rows)).toEqual(ids(individual.analysis.rows.filter(kept)));
    // Lecteurs de tout (sans écrire) : toutes les lignes, synchronisation enregistrée inchangée.
    for (const [name, permissions] of [
      ['Lou', [ALL]],
      ['Tom', [group('connectors'), ...TYPES.map(readType)]],
    ] as const) {
      await member(app, owner.id, name, [...permissions]);
      const v = await views();
      expect(v.sync).toEqual(individual.sync);
      expect(ids(v.analysis.rows)).toEqual(ids(individual.analysis.rows));
      expect(leaks(v.analysis.rows, ['SECRET-LIEE'])).toEqual(['SECRET-LIEE']);
    }
  }, 60_000);
});
