/** Contraintes de date et date limite échangées avec Microsoft Project (D-559 ; UC-06, UC-16), API réelle : exporter, relire dans un autre projet. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import type { TaskConstraint } from '../../src/core/domain/task-constraint';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const CASES: [string, TaskConstraint | null, string | null][] = [
  ['Libre', null, null],
  ['Au plus tard', { type: 'alap', date: null }, null],
  ['Début exact', { type: 'mso', date: '2029-03-05' }, null],
  ['Fin exacte', { type: 'mfo', date: '2029-03-09' }, '2029-03-12'],
  ['Pas avant', { type: 'snet', date: '2029-03-01' }, null],
  ['Pas finir avant', { type: 'fnet', date: '2029-03-08' }, null],
  ['Commencer avant', { type: 'snlt', date: '2029-03-06' }, null],
  ['Finir avant', { type: 'fnlt', date: '2029-03-15' }, null],
  ['Date limite seule', null, '2029-03-20'],
];

it('chaque contrainte et chaque date limite font l’aller et retour ; une tâche libre le reste ; une seconde lecture ne change rien', async () => {
  const from = (await app.call('projects.create', { name: 'Départ', code: 'DEP', methodKey: 'builtin.simple' })).id;
  for (const [title, constraint, deadline] of CASES) {
    const item = await app.call('items.create', { projectId: from, typeKey: 'action', title, fields: { debut: '2029-03-05', echeance: '2029-03-09' } });
    if (constraint || deadline) await app.call('items.setScheduling', { id: item.id, constraint, deadline });
  }
  const file = join(env.root, 'planning.xml');
  await app.call('documents.exportProjectPlanXml', { projectId: from, viewKey: 'planning', targetPath: file });
  const xml = readFileSync(file, 'utf8');
  const of = (name: string) => xml.slice(xml.indexOf(`<Name>${name}</Name>`), xml.indexOf('</Task>', xml.indexOf(`<Name>${name}</Name>`)));
  expect(of('Fin exacte')).toContain('<ConstraintType>3</ConstraintType><ConstraintDate>2029-03-09T17:00:00</ConstraintDate><Deadline>2029-03-12T17:00:00</Deadline>');
  expect(of('Au plus tard')).toContain('<ConstraintType>1</ConstraintType>');
  expect(of('Au plus tard')).not.toContain('ConstraintDate');
  // Codes écrits en dur : 5 = « pas plus tard » sur le début, 6 = « pas plus tôt » sur la fin, 7 = « pas plus tard » sur la fin (documentation de Microsoft).
  expect(CASES.map(([name]) => /<ConstraintType>(\d)</.exec(of(name))?.[1])).toEqual(['4', '1', '2', '3', '4', '6', '5', '7', '4']);
  expect(of('Libre')).toContain('<ConstraintType>4</ConstraintType><ConstraintDate>2029-03-05T08:00:00</ConstraintDate>');

  const to = (await app.call('projects.create', { name: 'Arrivée', code: 'ARR', methodKey: 'builtin.simple' })).id;
  const read = async () => {
    const p0 = await app.call('imports.preview', { target: { projectId: to }, sourcePath: file, typeKey: 'action' });
    const mapping = p0.columns.map((c) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[c.header] ?? '');
    const settings: ImportSettings = { mapping, keepHierarchy: true, keepProgress: true };
    return { settings, p: await app.call('imports.preview', { target: { projectId: to }, sourcePath: file, typeKey: 'action', settings }) };
  };
  const first = await read();
  await app.call('imports.execute', { target: { projectId: to }, sourcePath: file, typeKey: 'action', settings: first.settings, fingerprint: first.p.fingerprint });
  const items = await app.call('items.list', { projectId: to });
  for (const [title, constraint, deadline] of CASES) {
    const item = items.find((i) => i.title === title)!;
    expect([title, item.constraintType ?? null, item.constraintDate ?? null, item.deadline ?? null]).toEqual([title, constraint?.type ?? null, constraint?.date ?? null, deadline]);
  }
  expect((await read()).p.rows.map((r) => r.status)).toEqual(CASES.map(() => 'unchanged'));

  // Changée à la main ici : la relecture propose de remettre la valeur du fichier, et le dit.
  const moved = items.find((i) => i.title === 'Finir avant')!;
  await app.call('items.setScheduling', { id: moved.id, constraint: null, deadline: '2029-04-02' });
  const again = (await read()).p.rows.find((r) => r.title === 'Finir avant')!;
  expect(again.status).toBe('update');
  expect(again.changes).toContainEqual({ label: 'Dates imposées', before: 'date limite le 02/04/2029', after: 'Finir au plus tard le 15/03/2029, date limite le 02/04/2029' });

  // Annuler ce second import remet les dates imposées d'avant, sauf si quelqu'un les a changées depuis.
  const revertAfter = async (between: () => Promise<unknown>) => {
    const next = await read();
    const batch = await app.call('imports.execute', { target: { projectId: to }, sourcePath: file, typeKey: 'action', settings: next.settings, fingerprint: next.p.fingerprint });
    expect(await app.call('items.get', { id: moved.id })).toMatchObject({ constraintType: 'fnlt', deadline: '2029-04-02' });
    await between();
    await app.call('imports.revert', { id: batch.id, reason: 'Essai' });
    return app.call('items.get', { id: moved.id });
  };
  const back = await revertAfter(async () => undefined);
  expect([back.constraintType, back.deadline]).toEqual([undefined, '2029-04-02']);
  const kept = await revertAfter(() => app.call('items.setScheduling', { id: moved.id, constraint: { type: 'alap', date: null }, deadline: null }));
  expect([kept.constraintType, kept.deadline]).toEqual(['alap', undefined]);
});
