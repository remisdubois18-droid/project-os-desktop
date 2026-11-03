/**
 * T12a (D-112) — boucle impossible, garde d'usage au point : une règle ne déclenche JAMAIS une autre règle (seul le geste de la personne réveille les
 * règles). Règle A « arrive dans À faire → ranger dans En cours » et règle B « arrive dans En cours → ranger dans À faire » : un seul passage,
 * aucune exécution de B ; la règle dont l'effet pose l'étiquette qui la déclenche : une fois ; les écritures d'une règle ne publient AUCUN événement ;
 * un bouton de T11, une échéance ou une carte qui se répète ne réveillent aucune règle (règle d'or du concentrateur).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cardEventSubscribers, publishCardEvent, subscribeCardEvents } from '../../src/renderer/features/projects/views/automation-events';
import { publishLabelPosed, takeLabelPosed } from '../../src/renderer/features/projects/views/rules-events';
import { addRule, columnOfCard, fire, runsOf, setup, VIEW, type RulesWorld } from './t12-montage';

let w: RulesWorld | undefined;
afterEach(() => {
  w?.env.cleanup();
  w = undefined;
});

describe('T12a : une règle ne réveille jamais une autre règle', () => {
  it('A (À faire → En cours) et B (En cours → À faire) : un seul passage, B ne s’exécute pas, aucune pile', async () => {
    w = await setup(1);
    const a = await addRule(w.app, w.projectId, 'A', { when: { kind: 'arrives', column: w.todo }, only: [], then: [{ kind: 'move', column: w.doing }] });
    const b = await addRule(w.app, w.projectId, 'B', { when: { kind: 'arrives', column: w.doing }, only: [], then: [{ kind: 'move', column: w.todo }] });
    const seen: string[] = [];
    const off = subscribeCardEvents((e) => seen.push(e.kind));
    // La personne range la carte dans À faire.
    await w.app.call('board.placeCard', { itemId: w.items[0]!.id, viewKey: VIEW, columnId: w.todo });
    const r = await fire(w, { kind: 'card.moved', itemId: w.items[0]!.id });
    off();
    expect(r.outcomes.map((o) => o.ruleId)).toEqual([a]);
    expect(runsOf(w.app).map((x) => x.rule)).toEqual([a]);
    expect(runsOf(w.app).some((x) => x.rule === b)).toBe(false);
    expect(await columnOfCard(w, w.items[0]!.id)).toBe(w.doing); // un seul passage : la carte reste là où A l'a mise
    expect(seen).toEqual([]); // aucune écriture de règle n'a publié d'événement
    expect(cardEventSubscribers()).toBe(0);
  }, 300_000);

  it('deux règles d’étiquette qui se répondent : seule celle du geste de la personne agit', async () => {
    w = await setup(1);
    const a = await addRule(w.app, w.projectId, 'A', { when: { kind: 'labelAdded', label: w.urgent }, only: [], then: [{ kind: 'label', mode: 'add', label: w.semaine }] });
    await addRule(w.app, w.projectId, 'B', { when: { kind: 'labelAdded', label: w.semaine }, only: [], then: [{ kind: 'label', mode: 'add', label: w.urgent }, { kind: 'label', mode: 'remove', label: w.semaine }] });
    await w.app.call('label.attach', { itemId: w.items[0]!.id, labelId: w.urgent });
    const r = await fire(w, { kind: 'card.labelAdded', itemId: w.items[0]!.id, labelId: w.urgent });
    expect(r.outcomes.map((o) => o.ruleId)).toEqual([a]);
    const assigned = (await w.app.call('label.get', { projectId: w.projectId })).assignments.map((x) => x.labelId).sort();
    expect(assigned).toEqual([w.semaine, w.urgent].sort());
  }, 300_000);

  it('la règle dont l’effet pose l’étiquette qui la déclenche : une seule exécution', async () => {
    w = await setup(1);
    await addRule(w.app, w.projectId, 'Boucle', { when: { kind: 'labelAdded', label: w.urgent }, only: [], then: [{ kind: 'label', mode: 'add', label: w.urgent }, { kind: 'comment', text: 'vu' }] });
    await w.app.call('label.attach', { itemId: w.items[0]!.id, labelId: w.urgent });
    await fire(w, { kind: 'card.labelAdded', itemId: w.items[0]!.id, labelId: w.urgent });
    expect(runsOf(w.app)).toHaveLength(1);
    expect((await w.app.call('comment.list', { itemId: w.items[0]!.id })).comments).toHaveLength(1);
  }, 300_000);
});

describe('T12a : seul le geste de la personne réveille (concentrateur de T11)', () => {
  it('bouton, échéance qui se répète, carte qui se répète : valides mais remis à personne ; une origine « rule » est refusée de forme', () => {
    const got: string[] = [];
    const off = subscribeCardEvents((e) => got.push(`${e.origin}:${e.kind}`));
    const ids = { projectId: '00000000-0000-4000-8000-000000000001', itemId: '00000000-0000-4000-8000-000000000002' };
    for (const origin of ['button', 'due-repeat', 'card-repeat']) expect(publishCardEvent({ kind: 'card.moved', origin, ...ids })).toBe(true);
    expect(publishCardEvent({ kind: 'card.moved', origin: 'rule', ...ids })).toBe(false);
    expect(got).toEqual([]);
    expect(publishCardEvent({ kind: 'card.moved', origin: 'person', ...ids })).toBe(true);
    expect(got).toEqual(['person:card.moved']);
    off();
  });

  it('l’étiquette posée n’est reprise qu’une fois et ne survit pas à la publication', () => {
    const ids = { projectId: '00000000-0000-4000-8000-000000000001', itemId: '00000000-0000-4000-8000-000000000002' };
    let first: string | undefined;
    let second: string | undefined;
    const off = subscribeCardEvents((e) => {
      first = takeLabelPosed(e.itemId);
      second = takeLabelPosed(e.itemId);
    });
    publishLabelPosed(ids.projectId, ids.itemId, '00000000-0000-4000-8000-0000000000a1');
    expect([first, second]).toEqual(['00000000-0000-4000-8000-0000000000a1', undefined]);
    expect(takeLabelPosed(ids.itemId)).toBeUndefined();
    off();
  });
});
