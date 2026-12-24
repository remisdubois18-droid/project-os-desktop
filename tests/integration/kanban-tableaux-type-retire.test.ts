/**
 * Tableau ajouté dont le type d'élément n'existe plus dans la méthode (studio-5, UC-14, UC-16), sur l'API réelle : il se retrouve, se retire
 * du menu, et son étiquette se supprime ensuite. Il compte parmi les dix tant qu'il n'est pas retiré.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { boardsWithoutType, PROJECT_BOARDS_MAX, withProjectBoards } from '../../src/core/domain/project-boards';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const KEY = 'org.chantier';
async function publier(app: BackendApp, edit: (def: MethodDefinition) => void, from?: string): Promise<string> {
  const draft = await app.call('methods.createDraft', from ? { from: { key: KEY, version: from } } : { from: { key: 'builtin.simple', version: '1.6.0' }, key: KEY, name: 'Chantier type' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  edit(def);
  await app.call('methods.updateDraft', { key: KEY, version: draft.version, definition: def });
  await app.call('methods.publish', { key: KEY, version: draft.version });
  return draft.version;
}

describe('studio-5 : un tableau dont les éléments n’existent plus', () => {
  it('est listé, se retire du menu, puis son étiquette se supprime ; il ne se remet pas tant que son type manque', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const v1 = await publier(app, (def) => {
      const action = def.objectTypes.find((t) => t.key === 'action')!;
      def.objectTypes.push({ ...structuredClone(action), key: 'lot', label: 'Lot', pluralLabel: 'Lots', refPrefix: 'LOT' });
    });
    const projectId = (await app.call('projects.create', { name: 'Chantier A', methodKey: KEY })).id;
    const label = (await app.call('label.create', { projectId, name: 'Lots urgents', color: 'bleu' })).labels[0]!;
    const add = (name: string, typeKeys: string[], labelId: string | null = null) => app.call('board.addBoard', { projectId, name, typeKeys, labelId, statusColumns: true });
    const lots = await add('Lots urgents', ['lot'], label.id);
    for (let i = 1; i < PROJECT_BOARDS_MAX; i++) await add(`Tableau ${i}`, i === 1 ? ['action', 'lot'] : ['action']);
    const v2 = await publier(app, (def) => void (def.objectTypes = def.objectTypes.filter((t) => t.key !== 'lot')), v1);

    // Avant le passage, la même fonction dit ce que la nouvelle version ne montrera plus.
    const { project, boards = [] } = await app.call('projects.get', { id: projectId });
    const next = (await app.call('methods.get', { key: KEY, version: v2 })).definition;
    expect(boardsWithoutType((await app.call('methods.get', { key: KEY, version: v1 })).definition, boards)).toEqual([]);
    expect(boardsWithoutType(next, boards).map((b) => b.name)).toEqual(['Lots urgents']);

    await app.call('projects.migrate', { id: projectId, rev: project.rev, toVersion: v2 });
    expect(withProjectBoards(next, boards).views.filter((v) => v.key.startsWith('tableau_'))).toHaveLength(PROJECT_BOARDS_MAX - 1);
    await expect(app.call('label.remove', { projectId, id: label.id })).rejects.toMatchObject({ message: expect.stringContaining('retirez d’abord ce tableau') });
    await expect(add('De trop', ['action'])).rejects.toMatchObject({ code: 'VALIDATION' });

    await app.call('board.retireBoard', { projectId, id: lots.id });
    expect(boardsWithoutType(next, (await app.call('projects.get', { id: projectId })).boards ?? [])).toEqual([]);
    await expect(app.call('board.restoreBoard', { projectId, id: lots.id })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Ses éléments n’existent plus dans la méthode.' });
    await app.call('label.remove', { projectId, id: label.id });
    await add('Une place de plus', ['action']);
  });
});
