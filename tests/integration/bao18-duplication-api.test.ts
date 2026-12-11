/**
 * BAO-18, étape B (UC-04, UC-05 ; UC-36 en contrainte) — la suite de l'écran (`project-copy/project-copy-run.ts`, `performProjectCopy`) rejouée contre le
 * vrai module. Preuves : projet neuf de la même méthode et de la même version, sans code ; éléments des types choisis au statut de départ, étape reprise,
 * dates décalées, parent (BAO-2) et références réécrits vers l'élément copié, étiquettes et cases décochées ; dépendances internes avec leur type et leur
 * décalage (GANTT-LIENS), jamais une dépendance vers un autre projet ; fins prévues des étapes ; le projet source n'est pas touché ; bilan exact ; arrêt
 * propre ; refus de la source (tableau libre, version archivée, supprimé, prêté à ce poste) sans rien créer ; compte qui ne lit pas tout : rien créé, aucun
 * refus inscrit au Journal ; cartes archivées écartées, étiquettes non posées non recréées ; refus après la création (projet partiel, rien après, aucun refus inscrit). Dates fixes.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { SOURCE_DELETED, SOURCE_DEPRECATED, SOURCE_FREE_BOARD, SOURCE_LENT_HERE, SOURCE_UNREAD } from '../../src/core/domain/project-copy';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p?: unknown) => Promise<unknown>)(m, p);

/** Méthode par phases, clé propre, avec un champ `reference` sur l'action. */
function method(): MethodDefinition {
  const def = structuredClone(phasesMethod) as MethodDefinition;
  def.key = 'test.bao18';
  def.name = 'Méthode de la duplication';
  def.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'suite_de', label: 'Suite de', type: 'reference', refType: 'action' });
  return def;
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: method() });
  const p = await app.call('projects.create', { name: 'Refonte', code: 'REF-1', description: 'Le projet modèle', methodKey: 'test.bao18', fields: { objectifs: 'Livrer', date_debut: '2026-01-05' } });
  const projectId = p.id;
  await app.call('phases.plan', { projectId, phaseKey: 'cadrage', plannedEnd: '2026-02-27' });
  const make = (typeKey: string, title: string, extra: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, ...extra } as never) as Promise<Item>;
  const L1 = await make('livrable', 'Note de cadrage', { fields: { echeance: '2026-02-20' } });
  const A1 = await make('action', 'Recenser', { fields: { debut: '2026-01-10', echeance: '2026-01-20' }, parentId: L1.id, phase: 'cadrage' });
  // « Rédiger » renvoie à « Arbitrer », créé après lui : la référence est posée après toutes les créations (`items.update`).
  const A2 = await make('action', 'Rédiger');
  const A3 = await make('action', 'Arbitrer', { phase: 'realisation' });
  await app.call('items.update', { id: A2.id, rev: A2.rev, fields: { suite_de: A3.id } });
  const D1 = await make('decision', 'Choix du prestataire');
  const R1 = await make('reunion', 'Comité', { fields: { date_reunion: '2026-01-15' } });
  const label = (await app.call('label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels[0]!;
  await app.call('label.attach', { itemId: A1.id, labelId: label.id });
  const list = await app.call('checklist.add', { itemId: A1.id, text: 'Lister les services' });
  await app.call('checklist.toggle', { id: list.lists[0]!.entries[0]!.id, done: true });
  await app.call('comment.add', { itemId: A1.id, text: 'Commentaire qui ne se copie pas' });
  await app.call('links.create', { projectId, fromId: A2.id, toId: A1.id, kind: 'depends_on', dependencyType: 'ss', lagDays: 2 });
  await app.call('links.create', { projectId, fromId: A3.id, toId: A2.id, kind: 'depends_on' });
  await app.call('links.create', { projectId, fromId: A1.id, toId: D1.id, kind: 'depends_on' });
  const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
  const O1 = await app.call('items.create', { projectId: other.id, typeKey: 'action', title: 'Ailleurs' });
  await app.call('links.create', { projectId, fromId: A1.id, toId: O1.id, kind: 'depends_on' });
  const cur = await app.call('items.get', { id: A1.id });
  await app.call('items.transition', { id: A1.id, rev: cur.rev, to: 'terminee' });
  return { app, projectId, L1, A1, A2, A3, D1, R1 };
}

/** Empreinte du projet source : fiche, éléments, liens, étapes, étiquettes, historique. */
const footprint = async (app: BackendApp, projectId: string) =>
  JSON.stringify([
    (await app.call('projects.get', { id: projectId })).project,
    await app.call('items.list', { projectId, includeDeleted: true }),
    await app.call('links.list', { projectId }),
    (await app.call('phases.overview', { projectId })).phases,
    await app.call('label.get', { projectId }),
    await app.call('history.list', { projectId }),
  ]);

const projectCount = async (app: BackendApp) => (await app.call('projects.list', { deleted: 'include' })).length;

describe('BAO-18 B : dupliquer un projet géré par une méthode', () => {
  it('copie complète : méthode et version, éléments au statut de départ, dates décalées, parent, référence, étiquettes, cases, dépendances ; source intacte', async () => {
    const t = await setup();
    const before = await footprint(t.app, t.projectId);
    const out = await performProjectCopy(callOf(t.app), { sourceId: t.projectId, name: 'Copie de Refonte', typeKeys: ['livrable', 'action'], dates: { mode: 'shift', days: 7 } });
    expect(out.refusal).toBeNull();
    const r = out.result!;
    expect(r.failure).toBeNull();
    expect(r).toMatchObject({ complete: true, stopped: false, itemsDone: 4, itemsTotal: 4, phasesDone: 1, labelsDone: 1, refsDone: 1, linksDone: 2, linksTotal: 2 });
    expect(r.skipped).toMatchObject({ notChosen: 2, linksOutside: 2, parentsAtRoot: 0, refsCleared: 0 });
    const copy = (await t.app.call('projects.get', { id: r.project!.id })).project;
    const source = (await t.app.call('projects.get', { id: t.projectId })).project;
    expect(copy).toMatchObject({ name: 'Copie de Refonte', code: null, description: 'Le projet modèle', methodKey: 'test.bao18', methodVersion: source.methodVersion, status: 'active' });
    expect(copy.fields).toMatchObject({ objectifs: 'Livrer', date_debut: '2026-01-05' });
    const items = await t.app.call('items.list', { projectId: copy.id });
    const by = (title: string) => items.find((i) => i.title === title)!;
    expect(items.map((i) => i.title).sort()).toEqual(['Arbitrer', 'Note de cadrage', 'Recenser', 'Rédiger']);
    // Statut de départ, même pour l'action terminée dans la source.
    expect(by('Recenser').state).toBe('a_faire');
    expect(by('Note de cadrage').state).toBe('a_produire');
    expect(by('Recenser').phase).toBe('cadrage');
    expect(by('Arbitrer').phase).toBe('realisation');
    expect(by('Recenser').fields).toMatchObject({ debut: '2026-01-17', echeance: '2026-01-27' });
    expect(by('Note de cadrage').fields).toMatchObject({ echeance: '2026-02-27' });
    expect(by('Recenser').parentId).toBe(by('Note de cadrage').id);
    expect(by('Rédiger').fields.suite_de).toBe(by('Arbitrer').id);
    const labels = await t.app.call('label.get', { projectId: copy.id });
    expect(labels.labels.map((l) => l.name)).toEqual(['Urgent']);
    expect(labels.assignments).toEqual([{ itemId: by('Recenser').id, labelId: labels.labels[0]!.id }]);
    const checklist = await t.app.call('checklist.list', { itemId: by('Recenser').id });
    expect(checklist.entries.map((e) => [e.text, e.done])).toEqual([['Lister les services', false]]);
    expect((await t.app.call('comment.list', { itemId: by('Recenser').id })).comments).toEqual([]);
    const links = await t.app.call('links.list', { projectId: copy.id });
    const shape = links.map((l) => [items.find((i) => i.id === l.fromId)!.title, items.find((i) => i.id === l.toId)!.title, l.kind, l.dependencyType ?? 'fs', l.lagDays ?? 0]).sort();
    expect(shape).toEqual([['Arbitrer', 'Rédiger', 'depends_on', 'fs', 0], ['Rédiger', 'Recenser', 'depends_on', 'ss', 2]]);
    // Aucun lien vers l'autre projet ni vers la décision non copiée.
    expect(links.every((l) => items.some((i) => i.id === l.toId))).toBe(true);
    const phases = (await t.app.call('phases.overview', { projectId: copy.id })).phases;
    expect(phases.find((p) => p.key === 'cadrage')!.plannedEnd).toBe('2026-03-06');
    expect(await footprint(t.app, t.projectId)).toBe(before);
  }, 120_000);

  it('dates vidées, parent non copié : l’élément va à la racine et le bilan le dit', async () => {
    const t = await setup();
    const out = await performProjectCopy(callOf(t.app), { sourceId: t.projectId, name: 'Sans dates', typeKeys: ['action'], dates: { mode: 'clear' } });
    const r = out.result!;
    expect(r.complete).toBe(true);
    expect(r.skipped).toMatchObject({ parentsAtRoot: 1, notChosen: 3 });
    const items = await t.app.call('items.list', { projectId: r.project!.id });
    const recenser = items.find((i) => i.title === 'Recenser')!;
    expect(recenser.parentId).toBeUndefined();
    expect(recenser.fields.debut ?? null).toBeNull();
    expect(recenser.fields.echeance ?? null).toBeNull();
    expect((await t.app.call('phases.overview', { projectId: r.project!.id })).phases.every((p) => p.plannedEnd === null)).toBe(true);
  }, 120_000);

  it('arrêt : le projet partiel reste, rien de plus n’est créé, la source est intacte', async () => {
    const t = await setup();
    const before = await footprint(t.app, t.projectId);
    let creates = 0;
    const counting: CopyCall = async (m, p) => {
      if (m === 'items.create') creates += 1;
      return callOf(t.app)(m, p);
    };
    const out = await performProjectCopy(counting, { sourceId: t.projectId, name: 'Arrêtée', typeKeys: ['livrable', 'action'], dates: { mode: 'keep' }, shouldStop: () => creates >= 2 });
    const r = out.result!;
    expect(r.stopped).toBe(true);
    expect(r.complete).toBe(false);
    // Arrêt avant les étiquettes du second élément : un élément compté fait, le second créé mais incomplet (le bilan dit « partiel »).
    expect(r.itemsDone).toBe(1);
    expect(await t.app.call('items.list', { projectId: r.project!.id })).toHaveLength(2);
    expect((await t.app.call('label.get', { projectId: r.project!.id })).assignments).toEqual([]);
    expect(await t.app.call('links.list', { projectId: r.project!.id })).toEqual([]);
    expect(await footprint(t.app, t.projectId)).toBe(before);
  }, 120_000);

  it('cartes archivées du tableau : jamais copiées, comptées ; seules les étiquettes posées sur un élément copié sont recréées', async () => {
    const t = await setup();
    const gone = (await t.app.call('items.create', { projectId: t.projectId, typeKey: 'action', title: 'Abandonnée' })) as Item;
    const later = (await t.app.call('label.create', { projectId: t.projectId, name: 'Plus tard', color: 'bleu' })).labels.find((l) => l.name === 'Plus tard')!;
    await t.app.call('label.create', { projectId: t.projectId, name: 'Inutilisée', color: 'vert' });
    await t.app.call('label.attach', { itemId: gone.id, labelId: later.id });
    await t.app.call('board.archiveCards', { projectId: t.projectId, viewKey: 'kanban', itemIds: [gone.id] });
    const before = await footprint(t.app, t.projectId);
    const out = await performProjectCopy(callOf(t.app), { sourceId: t.projectId, name: 'Sans archives', typeKeys: ['livrable', 'action'], dates: { mode: 'keep' } });
    const r = out.result!;
    expect(r.complete).toBe(true);
    expect(r).toMatchObject({ itemsDone: 4, labelsDone: 1, labelsTotal: 1 });
    expect(r.skipped).toMatchObject({ archived: 1, notChosen: 2, labelsUnused: 2 });
    const items = await t.app.call('items.list', { projectId: r.project!.id });
    expect(items.map((i) => i.title)).not.toContain('Abandonnée');
    expect((await t.app.call('label.get', { projectId: r.project!.id })).labels.map((l) => l.name)).toEqual(['Urgent']);
    expect((await t.app.call('board.getArchive', { projectId: r.project!.id })).cards).toEqual([]);
    expect(await footprint(t.app, t.projectId)).toBe(before);
  }, 120_000);

  it('source refusée : tableau libre, version archivée, supprimé, prêté à ce poste — rien n’est créé', async () => {
    const t = await setup();
    const run = (sourceId: string) => performProjectCopy(callOf(t.app), { sourceId, name: 'X', typeKeys: [], dates: { mode: 'keep' } });
    const board = await t.app.call('projects.create', { name: 'Tableau', methodKey: 'builtin.board' });
    const count = await projectCount(t.app);
    expect(await run(board.id)).toEqual({ refusal: SOURCE_FREE_BOARD, result: null });
    // Prêté à ce poste : la ligne de relais que pose la réception d'un prêt (forme de `f3-donner.test.ts`).
    t.app.requireSession().db.run(`INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, counterpart_name, until_date, opened_at) VALUES ('0192f000-0000-7000-8000-00000000c100', ?, 'holds', 'lend', 'open', '0192f000-0000-7000-8000-00000000d100', 'Marie', '2026-12-01', '2026-10-29T09:00:00.000Z')`, t.projectId);
    expect(await run(t.projectId)).toEqual({ refusal: SOURCE_LENT_HERE, result: null });
    t.app.requireSession().db.run('DELETE FROM project_relays');
    const version = (await t.app.call('projects.get', { id: t.projectId })).project.methodVersion;
    await t.app.call('methods.deprecate', { key: 'test.bao18', version, reason: 'Remplacée' });
    expect(await run(t.projectId)).toEqual({ refusal: SOURCE_DEPRECATED(version), result: null });
    await t.app.call('methods.reinstate', { key: 'test.bao18', version });
    const p = (await t.app.call('projects.get', { id: t.projectId })).project;
    await t.app.call('projects.delete', { id: p.id, rev: p.rev });
    expect(await run(t.projectId)).toEqual({ refusal: SOURCE_DELETED, result: null });
    expect(await projectCount(t.app)).toBe(count);
  }, 120_000);
});

describe('BAO-18 B : droits lus sans trace (UC-36)', () => {
  const WS = { kind: 'workspace' } as const;
  const denials = (app: BackendApp) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

  async function team(permissions: AccessPermission[]) {
    const t = await setup();
    const owner = (await t.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const coline = await t.app.call('access.createAccount', { name: 'Coline' });
    const role = await t.app.call('access.createRole', { name: 'Rôle', permissions });
    await t.app.call('access.assign', { accountId: coline.id, roleId: role.id, scope: WS });
    await t.app.call('access.selectAccount', { accountId: coline.id });
    return { ...t, owner, coline };
  }

  it('compte qui ne lit qu’une partie des éléments : rien n’est créé, aucun refus inscrit au Journal, la phrase le dit', async () => {
    const t = await team([
      { grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'title', value: 'Recenser' } },
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS },
      { grant: { kind: 'capability', method: 'projects.create' }, scope: WS },
    ]);
    const before = denials(t.app);
    await t.app.call('access.selectAccount', { accountId: t.owner.id });
    const count = await projectCount(t.app);
    await t.app.call('access.selectAccount', { accountId: t.coline.id });
    const out = await performProjectCopy(callOf(t.app), { sourceId: t.projectId, name: 'Copie', typeKeys: ['action'], dates: { mode: 'keep' } });
    expect(out).toEqual({ refusal: SOURCE_UNREAD, result: null });
    expect(denials(t.app)).toBe(before);
    await t.app.call('access.selectAccount', { accountId: t.owner.id });
    expect(await projectCount(t.app)).toBe(count);
  }, 120_000);

  // Le créateur d'un projet en est le propriétaire (P1a) et y a donc toutes les écritures : le refus après la création vient d'un changement de
  // droits pendant la copie. Ici, l'administrateur reprend la propriété du projet neuf dès sa création (vraie opération `access.transferProjectOwner`,
  // ancienne propriétaire gardée en lecture) ; il reste à Coline son rôle d'espace : créer un projet, planifier une étape, créer une étiquette.
  it('refus après la création (crée des projets, pas des éléments) : la copie s’arrête, le projet est partiel, rien de créé après, aucun refus inscrit', async () => {
    const t = await team([
      { grant: { kind: 'nature', nature: 'read' }, scope: WS },
      { grant: { kind: 'capability', method: 'projects.create' }, scope: WS },
      { grant: { kind: 'capability', method: 'phases.plan' }, scope: WS },
      { grant: { kind: 'capability', method: 'label.create' }, scope: WS },
    ]);
    const before = denials(t.app);
    const calls: string[] = [];
    const counting: CopyCall = async (m, p) => {
      calls.push(m);
      const answer = await callOf(t.app)(m, p);
      if (m === 'projects.create') {
        await t.app.call('access.selectAccount', { accountId: t.owner.id });
        await t.app.call('access.transferProjectOwner', { projectId: (answer as { id: string }).id, newOwnerId: t.owner.id, formerAccess: 'read', motif: 'Reprise' });
        await t.app.call('access.selectAccount', { accountId: t.coline.id });
      }
      return answer;
    };
    const out = await performProjectCopy(counting, { sourceId: t.projectId, name: 'Copie refusée', typeKeys: ['livrable', 'action'], dates: { mode: 'keep' } });
    expect(out.refusal).toBeNull();
    const r = out.result!;
    expect(r.project).not.toBeNull();
    expect(r.complete).toBe(false);
    expect(r.stopped).toBe(false);
    expect(r.failure).toMatchObject({ stage: 'items', code: 'FORBIDDEN' });
    expect(r).toMatchObject({ phasesDone: 1, labelsDone: 1, itemsDone: 0, refsDone: 0, linksDone: 0 });
    // Le refus est lu sans trace : aucun appel `items.create` ni rien après lui.
    const created = calls.indexOf('projects.create');
    expect(calls.slice(created + 1).filter((m) => !m.startsWith('access.'))).toEqual(['phases.plan', 'label.create']);
    expect(denials(t.app)).toBe(before);
    await t.app.call('access.selectAccount', { accountId: t.owner.id });
    expect(await t.app.call('items.list', { projectId: r.project!.id })).toEqual([]);
    expect(await t.app.call('links.list', { projectId: r.project!.id })).toEqual([]);
    expect((await t.app.call('projects.get', { id: r.project!.id })).project.name).toBe('Copie refusée');
  }, 120_000);

  it('compte qui lit tout et crée des projets : la copie est faite, aucun refus inscrit', async () => {
    const t = await team([{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'all' }, scope: WS }]);
    const before = denials(t.app);
    const out = await performProjectCopy(callOf(t.app), { sourceId: t.projectId, name: 'Copie de Coline', typeKeys: ['livrable', 'action'], dates: { mode: 'keep' } });
    expect(out.refusal).toBeNull();
    expect(out.result!.failure).toBeNull();
    expect(out.result!.complete).toBe(true);
    expect(denials(t.app)).toBe(before);
  }, 120_000);
});
