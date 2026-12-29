/** D-992 : ce que gardent les gestes du planning d'un modèle. Les gestes eux-mêmes sont joués dans `d992-planning-modele.spec.ts`. */
import { describe, expect, it } from 'vitest';
import { phasesMethod } from '../../src/core/methods/builtin';
import { addNext, emptyProjectTemplate, setMeetingDay, setRunsheetDay, setSpan, shownSpans, type ProjectTemplateContent } from '../../src/core/project-templates';

const def = phasesMethod;
const action = def.objectTypes.find((t) => t.key === 'action')!;
const vide = emptyProjectTemplate({ key: def.key, version: def.version, name: def.name });
const taper = (c: ProjectTemplateContent, title: string, more: Partial<Parameters<typeof addNext>[4]> = {}) => addNext(c, def, action, title, { phase: null, parent: null, chained: true, ...more });
const jours = (c: ProjectTemplateContent) => c.items.map((i) => [i.title, shownSpans(c, def).get(i.key)?.start]);

describe('titres tapés à la suite', () => {
  it('chacun commence après le précédent ; une durée allongée repousse la suite', () => {
    const c = ['A', 'B', 'C'].reduce((x, t) => taper(x, t).content, vide);
    expect(jours(c)).toEqual([['A', 0], ['B', 1], ['C', 2]]);
    expect(c.links).toHaveLength(2);
    expect(jours(setSpan(c, def, c.items[0]!.key, { start: 0, end: 4 }))).toEqual([['A', 0], ['B', 5], ['C', 6]]);
  });

  it('sans la case, chacun commence au jour 1 et n’attend rien', () => {
    const c = taper(taper(vide, 'A').content, 'B', { chained: false }).content;
    expect(jours(c)).toEqual([['A', 0], ['B', 0]]);
    expect(c.links).toEqual([]);
  });

  it('dans un modèle de tâche, rangé sous la tâche, après la sous-tâche précédente et jamais après la tâche elle-même', () => {
    const top = taper(vide, 'Tâche');
    const one = taper(top.content, 'Un', { parent: top.key });
    const two = taper(one.content, 'Deux', { parent: top.key });
    expect(two.content.items.map((i) => i.parent)).toEqual([undefined, top.key, top.key]);
    expect(two.content.links).toEqual([{ from: two.key, to: one.key }]);
  });

  it('un élément sans jour n’est pas attendu', () => {
    const a = taper(vide, 'A');
    const c = taper(setSpan(a.content, def, a.key, null), 'B').content;
    expect(c.links).toEqual([]);
  });
});

it('une réunion et un déroulé changent de jour, et rien d’autre', () => {
  const meeting = { typeKey: 'reunion', title: 'Point', meetingType: 'suivi', phase: null, fields: {}, people: {}, day: 1, participants: [], agenda: [] };
  const c: ProjectTemplateContent = { ...vide, meetings: [meeting, { ...meeting, title: 'Autre' }], runsheets: [{ title: 'Bascule', day: 3, time: '18:00', notes: '', steps: [] }] };
  const next = setRunsheetDay(setMeetingDay(c, 0, 6), 0, 8);
  expect(next.meetings).toEqual([{ ...meeting, day: 6 }, { ...meeting, title: 'Autre' }]);
  expect(next.runsheets).toEqual([{ ...c.runsheets![0], day: 8 }]);
  expect(setRunsheetDay(vide, 0, 2)).toBe(vide);
});
