/** D-1550, D-1551 — travail fait et prévu d'une version au fil des jours ; éléments créés et terminés par mois. Heures de midi. */
import { describe, expect, it } from 'vitest';
import type { BurndownEvent } from '../../src/core/agile/burndown';
import { burnupDates, computeBurnup, flowItems } from '../../src/core/agile/burnup';
import { resolveAgileConfig } from '../../src/core/agile/config';
import { computeVersions } from '../../src/core/agile/versions';
import type { Item } from '../../src/core/contracts/entities';
import { monthlyFlow } from '../../src/core/domain/board-flow';
import { stateCategory } from '../../src/core/domain/method-model';
import { iterationsCourtes_2_6_0 as def } from '../../src/core/methods/library';
import { burnupSentence, monthlySentence } from '../../src/renderer/features/agile/agile-texts';
import { monthsStart } from '../../src/renderer/features/agile/ItemsPerMonth';
import { firstVersion } from '../../src/renderer/features/agile/VersionBurnup';
import { item } from '../fixtures/bao19/method';

const config = resolveAgileConfig(def).config!;
const at = (day: string) => `${day}T11:00:00.000Z`;
const born = (i: Item, day: string): Item => ({ ...i, createdAt: at(day) });
const version = (day: string, state = 'preparee') => born(item('version_produit', state), day);
const story = (day: string, state: string, points: number | undefined, v?: Item) => born(item('histoire', state, { ...(points === undefined ? {} : { estimation: points }), ...(v ? { version: v.id } : {}) }), day);
let seq = 0;
const change = (i: Item, day: string, field: string, before: unknown, after: unknown, action = field === 'state' ? 'transitioned' : 'updated', data: unknown = null): BurndownEvent => ({ seq: ++seq, at: at(day), entityId: i.id, action, changes: [{ field, before, after }], data });
const TODAY = '2031-01-10';
const burnup = (v: Item, items: Item[], events: BurndownEvent[] = [], today = TODAY) => computeBurnup({ def, config, version: v, items: [v, ...items], events, today });
const lines = (b: ReturnType<typeof burnup>) => b.points.map((p) => `${p.date.slice(8)}:${p.done}/${p.planned}`).join(' ');

describe('travail fait et prévu (D-1550)', () => {
  it('le prévu monte avec les ajouts, le fait avec les fins ; le dernier point est celui du tableau', () => {
    const v = version('2031-01-06');
    const [a, b, c] = [story('2031-01-02', 'terminee', 5, v), story('2031-01-08', 'prete', 3, v), story('2031-01-02', 'prete', 2, v)];
    const r = burnup(v, [a, b, c], [change(a, '2031-01-09', 'state', 'en_cours', 'terminee'), change(c, '2031-01-10', 'fields.version', null, v.id), change(a, '2031-01-07', 'fields.version', undefined, v.id)]);
    expect(lines(r)).toBe('06:0/0 07:0/5 08:0/8 09:5/8 10:5/10');
    const total = computeVersions(def, config, [v, a, b, c])!.versions[0]!;
    expect(r.points.at(-1)).toMatchObject({ planned: total.planned, done: total.completed });
  });
  it('un élément retiré, annulé ou rouvert fait redescendre la courbe, sans refaire le passé', () => {
    const v = version('2031-01-06');
    const [gone, dropped, back] = [story('2031-01-02', 'prete', 5), story('2031-01-02', 'abandonnee', 3, v), story('2031-01-02', 'en_cours', 2, v)];
    expect(stateCategory(def, 'histoire', 'abandonnee')).toBe('cancelled');
    const r = burnup(v, [gone, dropped, back], [change(gone, '2031-01-07', 'fields.version', v.id, null), change(dropped, '2031-01-08', 'state', 'prete', 'abandonnee'), change(back, '2031-01-07', 'state', 'en_cours', 'terminee'), change(back, '2031-01-09', 'state', 'terminee', 'en_cours')]);
    expect(lines(r)).toBe('06:0/10 07:2/5 08:2/2 09:0/2 10:0/2');
  });
  it('un statut renommé par une nouvelle version de la méthode garde sa date de fin', () => {
    const v = version('2031-01-06');
    const a = story('2031-01-02', 'terminee', 5, v);
    const r = burnup(v, [a], [change(a, '2031-01-07', 'state', 'en_cours', 'ancien_fini'), change(a, '2031-01-09', 'state', 'ancien_fini', 'terminee', 'migrated')]);
    expect(lines(r)).toBe('06:0/5 07:5/5 08:5/5 09:5/5 10:5/5');
  });
  it('une version livrée s’arrête à sa livraison, ou au dernier changement qui la touche', () => {
    const v = version('2031-01-06', 'livree');
    const [a, moved] = [story('2031-01-02', 'terminee', 5, v), story('2031-01-02', 'terminee', 3, version('2031-01-06'))];
    const events = [change(a, '2031-01-07', 'state', 'en_cours', 'terminee'), change(v, '2031-01-08', 'state', 'preparee', 'livree'), change(moved, '2031-01-08', 'fields.version', v.id, 'autre'), change(moved, '2031-02-01', 'state', 'en_cours', 'terminee')];
    expect(lines(burnup(v, [a, moved], events, '2031-03-01'))).toBe('06:0/8 07:5/8 08:5/5');
    const late = change(a, '2031-01-09', 'state', 'en_cours', 'terminee');
    expect(lines(burnup(v, [a], [events[1]!, late], '2031-03-01'))).toBe('06:0/5 07:0/5 08:0/5 09:5/5');
  });
  it('jours dessinés : tous, puis un par semaine ; le premier et le dernier toujours', () => {
    expect(burnupDates('2031-01-10', '2031-01-10')).toEqual(['2031-01-10']);
    expect(burnupDates('2031-01-01', '2031-01-31')).toHaveLength(31);
    const weeks = burnupDates('2031-01-01', '2031-03-05');
    expect([weeks[0], weeks[1], weeks.at(-2), weeks.at(-1)]).toEqual(['2031-01-01', '2031-01-08', '2031-02-26', '2031-03-05']);
    expect(burnupDates('2021-01-01', '2031-01-01').length).toBeLessThanOrEqual(32);
  });
  it('phrases : où en est la version, ce que le prévu est devenu, ce qui n’est pas compté', () => {
    const v = version('2031-01-09');
    const [a, b, none] = [story('2031-01-02', 'terminee', 1, v), story('2031-01-10', 'prete', 7, v), story('2031-01-02', 'prete', undefined, v)];
    const r = burnup(v, [a, b, none]);
    expect(burnupSentence(r.points, r.withoutPoints, 'points')).toBe('Fait au 10/01/2031 : 1 point sur 8 points. Reste : 7 points. Le 09/01/2031, le travail prévu était de 1 point. 1 élément sans points n’est pas compté.');
    const empty = burnup(v, [none]);
    expect(burnupSentence(empty.points, empty.withoutPoints, 'points')).toBe('Rien à dessiner : aucun élément de cette version n’a de points. 1 élément sans points n’est pas compté.');
    expect(burnupSentence(burnup(version('2031-01-10'), []).points, 0, 'points')).toMatch(/^Rien à dessiner/);
  });
  it('version montrée au départ : la prochaine à livrer qui contient quelque chose', () => {
    const [old, empty, next] = [version('2031-01-01', 'livree'), version('2031-01-01'), version('2031-01-01')];
    const all = computeVersions(def, config, [old, empty, next, story('2031-01-02', 'prete', 1, next)])!.versions;
    expect(firstVersion(all)!.id).toBe(next.id);
    expect(firstVersion([])).toBeUndefined();
  });
});

describe('créés et terminés par mois (D-1551)', () => {
  const flow = (items: Item[], events: BurndownEvent[] = [], today = TODAY) => monthlyFlow(flowItems(items, events), (state, c) => stateCategory(def, c.typeKey, state), today);
  it('aucun mois sauté ; annulé : nulle part ; rouvert : sa dernière fin seulement', () => {
    const [a, b, dropped, open] = [story('2030-11-05', 'terminee', 1), story('2030-11-06', 'terminee', 1), story('2030-10-01', 'abandonnee', 1), story('2031-01-03', 'prete', 1)];
    const events = [change(a, '2030-11-20', 'state', 'en_cours', 'terminee'), change(b, '2030-11-21', 'state', 'en_cours', 'terminee'), change(b, '2030-11-22', 'state', 'terminee', 'en_cours'), change(b, '2031-01-04', 'state', 'en_cours', 'terminee')];
    const f = flow([a, b, dropped, open], events);
    expect(f.months).toEqual([{ month: '2030-11', created: 2, finished: 1 }, { month: '2030-12', created: 0, finished: 0 }, { month: '2031-01', created: 1, finished: 1 }]);
    expect(monthlySentence(f)).toBe('Sur 3 mois : 3 éléments créés, 2 terminés. Il en reste 1 à finir aujourd’hui.');
  });
  it('un passage annulé ne déplace pas la fin', () => {
    const a = story('2030-11-05', 'terminee', 1);
    const events = [change(a, '2030-11-20', 'state', 'en_cours', 'terminee'), change(a, '2031-01-04', 'state', 'terminee', 'en_cours'), change(a, '2031-01-04', 'state', 'en_cours', 'terminee', 'transitioned', { undo: true })];
    expect(flow([a], events).months.map((m) => m.finished)).toEqual([1, 0, 0]);
  });
  it('douze mois au plus ; ce qui est plus ancien ne se compte pas dans les mois, mais reste à finir', () => {
    const f = flow([story('2020-05-05', 'prete', 1), story('2020-05-05', 'terminee', 1)]);
    expect([f.months.length, f.months[0]!.month, f.created, f.finished, f.open]).toEqual([12, '2030-02', 0, 0, 1]);
    expect(monthsStart(TODAY)).toBe('2030-02-01');
    expect(monthsStart('2031-12-31')).toBe('2031-01-01');
    expect(flow([]).months.map((m) => m.month)).toEqual(['2031-01']);
  });
});
