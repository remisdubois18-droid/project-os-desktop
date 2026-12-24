/** Automatismes d'un tableau ajouté (D-606) : boutons, règles et répétitions n'agissent que sur ses cartes, et leurs cartes neuves y entrent. */
import { afterEach, describe, expect, it } from 'vitest';
import type { ButtonSpec } from '../../src/core/domain/automation-steps';
import type { RuleSpec } from '../../src/core/domain/automation-rules';
import { dueKeyOf } from '../../src/core/domain/automation-dates';
import { withProjectBoards } from '../../src/core/domain/project-boards';
import { newId } from '../../src/core/domain/ids';
import { readButtonContext, runButton, targetCards } from '../../src/renderer/features/projects/views/automation-run';
import { planDue } from '../../src/renderer/features/projects/views/rules-due';
import { runRulesForEvent } from '../../src/renderer/features/projects/views/rules-run';
import { callOf, setup, TODAY } from './t11-exec-montage';

let clean: (() => void) | undefined;
afterEach(() => {
  clean?.();
  clean = undefined;
});

async function labelBoard() {
  const w = await setup(2, () => new Date(`${TODAY}T08:00:00.000Z`));
  clean = () => w.env.cleanup();
  const { app, projectId } = w;
  const site = (await app.call('label.create', { projectId, name: 'Site', color: 'bleu' })).labels.find((l) => l.name === 'Site')!;
  const [inside, outside] = [w.items[0]!, w.items[1]!];
  await app.call('label.attach', { itemId: inside.id, labelId: site.id });
  const board = await app.call('board.addBoard', { projectId, name: 'Site', typeKeys: ['action'], labelId: site.id, statusColumns: false });
  const at = { projectId, viewKey: board.viewKey };
  const [first] = (await app.call('board.createColumns', { ...at, columns: [{ label: 'Idées', rank: '00000001V' }] })).columns;
  const detail = await app.call('projects.get', { id: projectId });
  const def = withProjectBoards(detail.method.definition, detail.boards);
  const context = () => readButtonContext(callOf(app), { ...at, def, me: 'Moi' });
  return { ...w, site, inside, outside, at, first: first!.id, def, context };
}

describe('automatismes d’un tableau d’étiquette', () => {
  it('un bouton de colonne ne vise que les cartes du tableau', async () => {
    const w = await labelBoard();
    const spec: ButtonSpec = { target: { kind: 'column', column: w.first, doneOnly: false }, steps: [{ kind: 'archive' }] };
    expect(targetCards(await w.context(), spec, null).map((c) => c.id)).toEqual([w.inside.id]);
  });

  it('un bouton « nouvelle carte » la fait entrer dans le tableau', async () => {
    const w = await labelBoard();
    const template = (await w.app.call('board.saveTemplate', { projectId: w.projectId, typeKey: 'action', title: 'Page', fields: {}, labelNames: [], entries: [] })).id;
    const spec: ButtonSpec = { target: { kind: 'new', template, column: w.first }, steps: [] };
    const saved = await w.app.call('automation.saveButton', { ...w.at, scope: 'board', title: 'Nouvelle page', spec: spec as never });
    const r = await runButton(callOf(w.app), await w.context(), { buttonId: saved.buttons[0]!.id, scope: 'board', spec, pressedId: null, today: TODAY, station: 'poste-essai', pressId: newId() });
    expect([r.failures, r.created]).toEqual([[], 1]);
    expect(targetCards(await w.context(), { target: { kind: 'column', column: w.first, doneOnly: false }, steps: [] }, null).map((c) => c.id)).toContain(r.effects.cards[0]!.id);
  });

  it('une règle, d’échéance ou de geste, laisse tranquille une carte qui n’y est pas', async () => {
    const w = await labelBoard();
    const key = dueKeyOf(w.def.objectTypes.find((t) => t.key === 'action'))!;
    for (const i of [w.inside, w.outside]) await w.app.call('items.update', { id: i.id, rev: i.rev, fields: { [key]: TODAY } });
    const rule = (name: string, spec: RuleSpec) => w.app.call('rule.create', { ...w.at, name, spec: spec as never });
    await rule('Du jour', { when: { kind: 'dueToday' }, only: [], then: [{ kind: 'comment', text: 'Pour aujourd’hui' }] } as RuleSpec);
    const state = await rule('Terminée', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'Fini' }] } as RuleSpec);
    expect(planDue(await w.context(), state, new Set(), TODAY).map((p) => p.itemId)).toEqual([w.inside.id]);
    const fire = async (itemId: string) => (await runRulesForEvent(callOf(w.app), await w.context(), { state, event: { kind: 'card.done', itemId }, station: 'poste-essai' })).started;
    expect(await fire(w.outside.id)).toBe(0);
    expect(await fire(w.inside.id)).toBe(1);
  });
});
