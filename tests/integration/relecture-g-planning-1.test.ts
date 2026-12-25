/**
 * Défaut G-planning-1 : « Annuler ce lot… » d'un planning promettait les valeurs d'avant l'import, mais laissait l'avancement réel et la référence créée
 * par l'import. API réelle.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import type { Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';
import { echanger, fermerPostes, lire, memeEtat, partage } from '../helpers/postes';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let path: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Suivi', code: 'S', methodKey: 'builtin.simple' })).id;
  path = join(env.root, 'suivi.xml');
});
afterEach(() => {
  fermerPostes();
  env.cleanup();
});

const add = (title: string, fields: Item['fields'] = { debut: '2026-01-05', echeance: '2026-01-09' }, parentId?: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields, ...(parentId ? { parentId } : {}) });
const progress = (id: string, percentComplete: number, actualStart: string | null = null, actualEnd: string | null = null) => app.call('items.setProgress', { id, percentComplete, actualStart, actualEnd });
const all = async () => new Map((await app.call('items.list', { projectId })).map((i) => [i.title, i]));
/** Ce que l'annulation doit rendre : tout l'élément, sauf sa révision et l'heure et l'auteur de la dernière écriture. */
const content = (items: Map<string, Item>) => [...items.values()].map((i) => ({ ...i, rev: 0, updatedAt: '', updatedBy: '' }));

type Task = { name: string; pct?: number; as?: string; af?: string; bs?: string; bf?: string; start?: string; noLaterThan?: string; deadline?: string; after?: number };
/** Planning enregistré par Microsoft Project ; `after` : numéro de la tâche dont celle-ci dépend ; `noLaterThan` : « Ne pas commencer après ». */
const file = (tasks: Task[]) =>
  writeFileSync(
    path,
    `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="http://schemas.microsoft.com/project"><Name>suivi.xml</Name><Tasks>${tasks
      .map(
        (t, i) =>
          `<Task><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>${t.name}</Name><OutlineLevel>1</OutlineLevel><Start>${t.start ?? '2026-01-05'}T08:00:00</Start><Finish>2026-01-09T17:00:00</Finish>` +
          (t.noLaterThan ? `<ConstraintType>5</ConstraintType><ConstraintDate>${t.noLaterThan}T08:00:00</ConstraintDate>` : '') +
          (t.deadline ? `<Deadline>${t.deadline}T17:00:00</Deadline>` : '') +
          `<Summary>0</Summary><PercentComplete>${t.pct ?? 0}</PercentComplete>` +
          (t.as ? `<ActualStart>${t.as}T08:00:00</ActualStart>` : '') +
          (t.af ? `<ActualFinish>${t.af}T17:00:00</ActualFinish>` : '') +
          (t.after ? `<PredecessorLink><PredecessorUID>${t.after}</PredecessorUID><Type>1</Type></PredecessorLink>` : '') +
          (t.bs ? `<Baseline><Number>0</Number><Start>${t.bs}T08:00:00</Start><Finish>${t.bf}T17:00:00</Finish></Baseline>` : '') +
          '</Task>',
      )
      .join('')}</Tasks></Project>`,
  );
async function run() {
  const target = { projectId };
  const first = await app.call('imports.preview', { target, sourcePath: path, typeKey: 'action' });
  const settings: ImportSettings = { mapping: first.columns.map((c) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[c.header] ?? ''), keepHierarchy: true, keepProgress: true, keepLinks: true };
  const p = await app.call('imports.preview', { target, sourcePath: path, typeKey: 'action', settings });
  expect(p.problems).toEqual([]);
  return app.call('imports.execute', { target, sourcePath: path, typeKey: 'action', settings, fingerprint: p.fingerprint });
}
const revert = (id: string) => app.call('imports.revert', { id, reason: 'Essai' });
const db = () => app.requireSession().db;

it('rend exactement l’état d’avant : avancement, dates réelles, dates imposées, champs, liens et référence', async () => {
  const started = await add('Commencée');
  await progress(started.id, 20, '2026-01-06');
  await add('Sans avancement');
  const ended = await add('Finie');
  await progress(ended.id, 100, '2026-01-05', '2026-01-08');
  await app.call('items.setScheduling', { id: started.id, constraint: null, deadline: '2026-01-16' });
  await app.call('baselines.capture', { projectId, label: 'Référence de départ' });
  const [before, references] = [content(await all()), await app.call('baselines.list', { projectId })];

  const bs = { bs: '2026-01-05', bf: '2026-01-07' };
  file([
    { name: 'Commencée', pct: 60, as: '2026-01-05', start: '2026-01-06', deadline: '2026-01-23', ...bs },
    { name: 'Sans avancement', pct: 100, as: '2026-01-05', af: '2026-01-09', after: 1, ...bs },
    { name: 'Finie', pct: 40, as: '2026-01-05', ...bs },
    { name: 'Nouvelle', pct: 30, as: '2026-01-05', ...bs },
  ]);
  const batch = await run();
  expect(batch.counts).toMatchObject({ created: 1, updated: 3 });
  const after = await all();
  expect(after.get('Commencée')).toMatchObject({ percentComplete: 60, actualStart: '2026-01-05', deadline: '2026-01-23', fields: { debut: '2026-01-06' } });
  expect(after.get('Finie')).toMatchObject({ percentComplete: 40 });
  expect(await app.call('baselines.list', { projectId })).toHaveLength(2);
  expect(await app.call('links.list', { projectId })).toHaveLength(1);

  await revert(batch.id);
  expect(content(await all())).toEqual(before);
  expect(await app.call('baselines.list', { projectId })).toEqual(references);
  expect(await app.call('links.list', { projectId })).toEqual([]);
  // L'historique dit ce qui a été retiré, et la protection des références est en place comme avant.
  const [last] = await app.call('history.list', { projectId, limit: 1 });
  expect(last!.data).toMatchObject({ summary: expect.stringContaining('référence n° 2 « Référence reprise de suivi.xml » retirée') });
  expect(() => db().run('DELETE FROM project_baselines')).toThrow(/IMMUTABLE/);
});

describe('ce que la personne a changé depuis l’import reste', () => {
  it('l’avancement, un lien ; le reste est rendu', async () => {
    const [a, b, c] = [await add('Alpha'), await add('Bêta'), await add('Gamma')];
    for (const x of [a, b, c]) await progress(x.id, 20, '2026-01-05');
    file([{ name: 'Alpha', pct: 60, as: '2026-01-05' }, { name: 'Bêta', pct: 60, as: '2026-01-05', after: 1 }, { name: 'Gamma', pct: 60, as: '2026-01-05', after: 1 }]);
    const batch = await run();
    await progress(a.id, 80, '2026-01-05');
    const links = await app.call('links.list', { projectId });
    const kept = links.find((l) => l.fromId === b.id)!;
    await app.call('links.update', { id: kept.id, lagDays: 2 });
    await revert(batch.id);
    const now = await all();
    expect([now.get('Alpha'), now.get('Bêta'), now.get('Gamma')].map((i) => i!.percentComplete)).toEqual([80, 20, 20]);
    expect((await app.call('links.list', { projectId })).map((l) => [l.id, l.lagDays])).toEqual([[kept.id, 2]]);
  });

  it('un lien changé vers un élément créé par le lot part avec cet élément', async () => {
    const a = await add('Alpha');
    file([{ name: 'Alpha' }, { name: 'Nouvelle', after: 1 }]);
    const batch = await run();
    const [link] = await app.call('links.list', { projectId });
    await app.call('links.update', { id: link!.id, lagDays: 2 });
    await revert(batch.id);
    expect(await app.call('links.list', { projectId })).toEqual([]);
    expect([...(await all()).keys()]).toEqual([a.title]);
  });

  it('des sous-éléments rangés dessous : le lot s’annule quand même, l’avancement et la contrainte se calculent alors depuis eux', async () => {
    const a = await add('Alpha');
    await progress(a.id, 20, '2026-01-05');
    await app.call('items.setScheduling', { id: a.id, constraint: { type: 'snlt', date: '2026-01-08' }, deadline: null });
    file([{ name: 'Alpha', pct: 60, as: '2026-01-05', noLaterThan: '2026-01-07' }, { name: 'Nouvelle' }]);
    const batch = await run();
    expect((await all()).get('Alpha')).toMatchObject({ percentComplete: 60, constraintDate: '2026-01-07' });
    await add('Dessous', {}, a.id);
    await revert(batch.id);
    expect([...(await all()).keys()].sort()).toEqual(['Alpha', 'Dessous']);
  });
});

it('un lot importé avant cette correction : l’annulation rend le reste, et l’écran dit d’avance que l’avancement ne le sera pas', async () => {
  const a = await add('Alpha');
  await progress(a.id, 20, '2026-01-05');
  file([{ name: 'Alpha', pct: 60, as: '2026-01-05', start: '2026-01-06', bs: '2026-01-05', bf: '2026-01-07' }]);
  const batch = await run();
  expect(batch.revertible).toEqual({ ok: true, reasons: [] });
  // Lot tel qu'il était gardé avant : sans l'avancement d'avant.
  db().exec('DROP TRIGGER import_rows_no_update');
  db().run(`UPDATE import_rows SET before = json_remove(before, '$.progress')`);
  const [old] = await app.call('imports.list', { projectId });
  expect(old!.revertible).toEqual({ ok: true, reasons: [], kept: [expect.stringContaining('avancement')] });
  await revert(batch.id);
  expect((await all()).get('Alpha')).toMatchObject({ percentComplete: 60, fields: { debut: '2026-01-05' } });
  expect(await app.call('baselines.list', { projectId })).toEqual([]);
  expect((await app.call('imports.list', { projectId }))[0]!.revertible.kept).toBeUndefined();
});

it('une référence enregistrée par la personne n’est jamais retirée, même quand l’import n’en a créé aucune', async () => {
  await add('Alpha');
  file([{ name: 'Alpha', start: '2026-01-06' }]);
  const batch = await run();
  await app.call('baselines.capture', { projectId, label: 'Référence reprise de suivi.xml' });
  await revert(batch.id);
  expect(await app.call('baselines.list', { projectId })).toHaveLength(1);
});

it('projet partagé : l’annulation arrive chez les autres, référence retirée comprise', async () => {
  const { postes, scope, projet, fiche } = await partage('Ana', 'Bao');
  const [a, b] = postes as [(typeof postes)[number], (typeof postes)[number]];
  [app, projectId] = [a.app, projet];
  await progress(fiche, 20, '2026-01-05');
  file([{ name: lire(a, fiche).title, pct: 60, as: '2026-01-05', bs: '2026-01-05', bf: '2026-01-07' }]);
  const batch = await run();
  echanger([a, b]);
  expect(lire(b, fiche)).toMatchObject({ percentComplete: 60 });
  expect(b.s.baselines.list(projet)).toHaveLength(1);
  // L'autre poste annule : ce que garde le lot suffit.
  await b.app.call('imports.revert', { id: batch.id, reason: 'Essai' });
  echanger([a, b]);
  for (const p of [a, b]) {
    expect(lire(p, fiche), p.nom).toMatchObject({ percentComplete: 20, actualStart: '2026-01-05' });
    expect(p.s.baselines.list(projet), p.nom).toEqual([]);
  }
  memeEtat([a, b], scope);
});
