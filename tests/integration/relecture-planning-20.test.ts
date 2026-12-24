/**
 * Relecture d'ensemble, planning-20 — une tâche « le plus tard possible » placée deux semaines trop tôt : la fiche disait « contrainte tenue »
 * sans l'avoir comparée à rien. Elle dit maintenant la place que donnerait « Recalculer le planning… », lue sur un vrai service (SQLite temporaire).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findWorkflow } from '../../src/core/domain/method-model';
import { bannedWordsIn, sentencesOf, wordCount } from '../../src/core/ui/lexique';
import { testEnv, type TestEnv } from '../helpers/backend';

const pont = vi.hoisted(() => ({ app: null as unknown as BackendApp, refuse: new Set<string>() }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: (m: string, x: unknown) => (pont.refuse.has(m) ? Promise.reject(new Error('lecture en échec')) : pont.app.call(m as never, x as never)),
}));
// Chemin tenu dans une variable : le typage des essais (Node) ne suit pas le code d'interface, qui suppose le DOM.
const SECTION = '../../src/renderer/features/projects/ItemSchedulingSection';
const { readWhy } = (await import(/* @vite-ignore */ SECTION)) as { readWhy: (item: Item, def: MethodDefinition, items: readonly Item[]) => Promise<string[]> };

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let def: MethodDefinition;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  pont.app = app;
  pont.refuse.clear();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Paie', methodKey: 'builtin.simple' })).id;
  def = (await app.call('projects.get', { id: projectId })).method.definition;
});
afterEach(() => env.cleanup());

const action = (title: string, debut: string | null, echeance: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: { ...(debut ? { debut } : {}), echeance } });
const depends = (down: Item, up: Item) => app.call('links.create', { projectId, fromId: down.id, toId: up.id, kind: 'depends_on' });
const latest = (item: Item, deadline: string | null = null) => app.call('items.setScheduling', { id: item.id, constraint: { type: 'alap', date: null }, deadline });
const state = (item: Item, category: string) => app.requireSession().db.run('UPDATE items SET state = ? WHERE id = ?', findWorkflow(def, 'action')!.states.find((s) => s.category === category)!.key, item.id);
async function why(id: string): Promise<string[]> {
  const items = await app.call('items.list', { projectId });
  const lines = await readWhy(items.find((i) => i.id === id)!, def, items);
  for (const l of lines) {
    expect(bannedWordsIn(l), l).toEqual([]);
    for (const s of sentencesOf(l)) expect(wordCount(s), s).toBeLessThanOrEqual(25);
  }
  return lines;
}

describe('planning-20 : « le plus tard possible » dans « Pourquoi cette date ? »', () => {
  it('placée deux semaines trop tôt : la place du recalcul ; une fois à cette place, la contrainte est tenue', async () => {
    const preparer = await action('Préparer', '2027-01-04', '2027-01-05');
    const livrer = await action('Livrer', '2027-01-20', '2027-01-21');
    await depends(livrer, preparer);
    const set = await latest(preparer);
    expect(await why(preparer.id)).toEqual(['Le plus tard possible : le recalcul du planning la placerait du 18/01/2027 au 19/01/2027.']);
    await app.call('items.update', { id: set.id, rev: set.rev, fields: { debut: '2027-01-18', echeance: '2027-01-19' } });
    expect(await why(preparer.id)).toEqual(['Le plus tard possible : contrainte tenue.']);
  });

  it('une seule date ; la date limite borne la place', async () => {
    const preparer = await action('Préparer', null, '2027-01-04');
    const livrer = await action('Livrer', '2027-01-20', '2027-01-21');
    await depends(livrer, preparer);
    await latest(preparer);
    expect(await why(preparer.id)).toEqual(['Le plus tard possible : le recalcul du planning la placerait au 19/01/2027.']);
    await latest(preparer, '2027-01-12');
    expect(await why(preparer.id)).toEqual(['Le plus tard possible : le recalcul du planning la placerait au 12/01/2027.', 'La date limite du 12/01/2027 est tenue.']);
  });

  it.each(['active', 'done', 'cancelled'])('tâche dont l’état est « %s » : le recalcul ne la déplace pas, la fiche le dit', async (category) => {
    const preparer = await action('Préparer', '2027-01-04', '2027-01-05');
    const livrer = await action('Livrer', '2027-01-20', '2027-01-21');
    await depends(livrer, preparer);
    await latest(preparer);
    state(preparer, category);
    expect(await why(preparer.id)).toEqual(['Le plus tard possible : sans effet sur une tâche commencée, terminée ou annulée.']);
  });

  it('jours de travail non lus : la fiche ne dit pas « tenue » sans le savoir', async () => {
    const preparer = await action('Préparer', '2027-01-04', '2027-01-05');
    await latest(preparer);
    pont.refuse.add('workcal.get');
    expect(await why(preparer.id)).toEqual(['Le plus tard possible : s’applique au prochain recalcul du planning.']);
  });
});
