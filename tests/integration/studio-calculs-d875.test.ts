/** Règle « est ajouté » dans un vrai projet (D-875) et calculs refaits à l'ouverture (D-876). */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildWizardDefinition, emptyWizardAnswers } from '../../src/core/studio/wizard-model';
import { openWorkspaceDb, testEnv, type TestEnv } from '../helpers/backend';

type Any = any;
let env: TestEnv;
let app: BackendApp;
let directory: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  directory = join(env.workspacesDir, 'essai');
  await app.call('workspace.create', { directory, name: 'Essai' });
});
afterEach(() => env.cleanup());

it('assistant, « Décision d’un point », « est ajouté » : la réunion n’est demandée qu’après le refus', async () => {
  const definition = {
    ...buildWizardDefinition({ ...emptyWizardAnswers(), name: 'Chantier', stepsText: 'Étude\nTravaux', validations: { 0: 'Validation : Étude' }, meetings: [{ label: 'Réunion de chantier', step: 0, required: true }], rules: [{ template: 'point', target: 'meeting:0', effect: 'include' }] }),
    key: 'user.chantier',
    version: '1.0.0',
  };
  await app.call('methods.importDefinition', { definition });
  const { id } = await app.call('projects.create', { name: 'P', methodKey: 'user.chantier', fields: {} });
  const meetings = async () => ((await app.call('phases.overview', { projectId: id })) as Any).expected.meetings.map((m: Any) => m.label);
  expect(await meetings()).toEqual([]);
  const step = definition.phases[0]!;
  const { project } = (await app.call('projects.get', { id })) as Any;
  await app.call('phases.decide', { projectId: id, rev: project.rev, phaseKey: step.key, pointKey: step.points![0]!.id, kind: 'rejected', comment: 'À revoir' } as Any);
  expect(await meetings()).toEqual(['Réunion de chantier']);
});

it('un calcul enregistré faux d’un centime est refait une fois à l’ouverture, sauf dans un projet clôturé ou archivé', async () => {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' }, name: 'Calculs' });
  const definition = structuredClone(draft.definition);
  const type = definition.objectTypes[0]!;
  type.fields.push({ key: 'ht', label: 'HT', type: 'number' }, { key: 'ttc', label: 'TTC', type: 'number', formula: { op: 'round', digits: 2, arg: { op: 'mul', args: [{ field: 'ht' }, { value: 1.055 }] } } });
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const make = async (name: string) => {
    const { id } = await app.call('projects.create', { name, methodKey: draft.key, fields: {} });
    const item = (await app.call('items.create', { projectId: id, typeKey: type.key, title: 'Achat', fields: { ht: 9 } })) as Any;
    expect(item.fields.ttc).toBe(9.5);
    return { project: id, item: item.id as string, rev: item.rev as number };
  };
  const [open, closed, archived] = [await make('Ouvert'), await make('Clôturé'), await make('Archivé')];
  await app.call('workspace.close');
  const db = openWorkspaceDb(directory, env.settingsDir);
  db.run("UPDATE items SET fields = json_set(fields, '$.ttc', 9.49)");
  db.run("UPDATE projects SET status = 'closed' WHERE id = ?", closed.project);
  db.run("UPDATE projects SET status = 'archived' WHERE id = ?", archived.project);
  db.run("DELETE FROM workspace_meta WHERE key = 'computed_fields_rule'");
  db.close();
  await app.call('workspace.open', { directory });
  const read = async (id: string) => (await app.call('items.get', { id })) as Any;
  const [a, b] = [await read(open.item), await read(closed.item)].map((r) => r.item ?? r);
  expect(a.fields.ttc).toBe(9.5);
  expect(a.rev).toBe(open.rev);
  expect(b.fields.ttc).toBe(9.49);
  const c = await read(archived.item);
  expect((c.item ?? c).fields.ttc).toBe(9.49);
});
