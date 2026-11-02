/** Montage commun des essais des modèles de carte (T5b) : un espace, un projet à tableau libre, un second projet, des cartes. Aucun `.tsx`. */
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { PosError } from '../../src/core/contracts/errors';
import { expect } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

export const VIEW = 'kanban';
export const WS = { kind: 'workspace' } as const;

export async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

export async function publishFree(app: BackendApp, key: string): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  if (!def.objectTypes.some((t) => t.key === 'note')) def.objectTypes.push({ ...structuredClone(def.objectTypes[0]!), key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N' });
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

export interface Montage {
  env: TestEnv;
  app: BackendApp;
  libre: { id: string };
  autre: { id: string };
  todo: { id: string; label: string };
  doing: { id: string; label: string };
}

/** Un espace (sans équipe) avec deux projets à tableau libre ; l'appelant nettoie `env`. */
export async function montage(): Promise<Montage> {
  const env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishFree(app, 'essai.libre');
  const libre = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const autre = await app.call('projects.create', { name: 'Autre libre', methodKey: 'essai.libre' });
  const cols = (await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns;
  const todo = cols.find((c) => c.label === 'À faire')!;
  const doing = cols.find((c) => c.label === 'En cours')!;
  return { env, app, libre, autre, todo, doing };
}

/** Table des modèles lue en SQL direct (jamais par `board.getTemplates`), pour comparer avant et après. */
export const templateTables = (app: BackendApp) =>
  JSON.stringify(
    ['board_card_templates', 'board_card_template_labels', 'board_card_template_entries'].map((t) => app.requireSession().db.all<Record<string, unknown>>(`SELECT * FROM "${t}" ORDER BY rowid`)),
  );

export const eventsOf = (app: BackendApp, action: string) => app.requireSession().db.all<{ data: string; entity_id: string }>('SELECT data, entity_id FROM events WHERE action = ? ORDER BY rowid', action);
