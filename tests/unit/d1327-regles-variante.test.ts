/** Variante du planning (D-1050) : ses règles, une par une puis en suites de gestes au hasard. Elles étaient justes, mais aucun essai ne les gardait (D-1327). */
import { describe, expect, it } from 'vitest';
import type { DependencyType, Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { DEFAULT_CHANCE, forgetItems, type VariantContent } from '../../src/core/whatif/model';
import { addLink, overlayItem, overlayLinks, removeLink, setDates, setTiming, variantChanges, withChanges, withoutChanges } from '../../src/core/whatif/variant';

const def = { objectTypes: [{ key: 'action', roles: { start: 'debut', due: 'fin' }, fields: [], traits: [], workflow: 'w' }], workflows: [] } as unknown as MethodDefinition;
const VIDE: VariantContent = { items: {}, changed: {}, added: [], removed: [] };
const item = (n: number): Item => ({ id: `i${n}`, typeKey: 'action', state: 'x', fields: { debut: `2027-01-0${n + 1}`, fin: `2027-02-0${n + 1}` } }) as unknown as Item;
const lien = (from: number, to: number, more: Partial<Link> = {}): Link => ({ id: `l${from}${to}`, projectId: 'p', fromId: `i${from}`, toId: `i${to}`, kind: 'depends_on', createdAt: '', createdBy: '', ...more });
const items = [0, 1, 2, 3].map(item);
/** Liens que montre la variante : « de vers type décalage ». */
const montres = (real: readonly Link[], c: VariantContent) => overlayLinks(real, c, 'p').map((l) => `${l.fromId} ${l.toId} ${l.dependencyType ?? 'fs'}${l.lagDays ?? 0}`).sort();
const changements = (real: readonly Link[], c: VariantContent) => variantChanges(def, items, real, c);

describe('un lien du projet dans une variante', () => {
  const real = [lien(1, 0), lien(2, 1, { dependencyType: 'ss', lagDays: 2 })];

  it('retiré : il n’est plus montré, et l’écart le dit ; remis avec son type, il n’y a plus d’écart', () => {
    const c = removeLink(VIDE, 'l21');
    expect(montres(real, c)).toEqual(['i1 i0 fs0']);
    expect(changements(real, c)).toMatchObject([{ kind: 'link-removed', linkId: 'l21', from: { type: 'ss', lag: 2 } }]);
    const remis = addLink(c, real, { id: 'n0', fromId: 'i2', toId: 'i1', dependencyType: 'ss', lagDays: 2 });
    expect([remis, changements(real, remis)]).toEqual([VIDE, []]);
    expect(montres(real, addLink(c, real, { id: 'n0', fromId: 'i2', toId: 'i1', dependencyType: 'ff', lagDays: 0 }))).toEqual(['i1 i0 fs0', 'i2 i1 ff0']);
  });

  it('réglé autrement : le nouveau type est montré ; revenu à celui du projet, ce n’est plus un changement', () => {
    const c = setTiming(VIDE, real, 'l21', { type: 'ff', lag: 1 });
    expect(montres(real, c)).toEqual(['i1 i0 fs0', 'i2 i1 ff1']);
    expect(changements(real, c)).toMatchObject([{ kind: 'link-changed', linkId: 'l21', from: { type: 'ss', lag: 2 }, to: { type: 'ff', lag: 1 } }]);
    expect(setTiming(c, real, 'l21', { type: 'ss', lag: 2 })).toEqual(VIDE);
    // Le décalage seul, puis le type seul.
    expect(changements(real, setTiming(VIDE, real, 'l21', { type: 'ss', lag: 0 }))).toHaveLength(1);
    expect(changements(real, setTiming(VIDE, real, 'l21', { type: 'fs', lag: 2 }))).toHaveLength(1);
  });

  it('repris dans le projet : le changement quitte la variante ; reprise annulée, il y revient, sauf si le lien y a été retiré depuis', () => {
    const c = setTiming(VIDE, real, 'l21', { type: 'ff', lag: 1 });
    const pris = changements(real, c);
    expect(withoutChanges(c, pris)).toEqual(VIDE);
    expect(withChanges(VIDE, pris, new Map())).toEqual(c);
    const retire = removeLink(VIDE, 'l21');
    expect(withChanges(retire, pris, new Map())).toEqual(retire);
    // Un lien retiré puis remis dans le projet y porte un nouvel identifiant.
    expect(withChanges(VIDE, changements(real, retire), new Map([['l21', 'neuf']])).removed).toEqual(['neuf']);
  });
});

it('suites de gestes au hasard : la variante montre ce qui a été fait, et reprendre puis annuler ne perd rien', () => {
  let graine = 3;
  const hasard = (n: number) => ((graine = (graine * 1103515245 + 12345) & 0x7fffffff) >> 12) % n;
  const un = <T>(a: readonly T[]): T => a[hasard(a.length)]!;
  const TYPES: readonly DependencyType[] = ['fs', 'ss', 'ff'];
  for (let i = 0; i < 1_500; i += 1) {
    const real: Link[] = [];
    for (let a = 0; a < 4; a += 1) for (let b = 0; b < 4; b += 1) if (a !== b && hasard(3) === 0) real.push(lien(a, b, { ...(hasard(3) === 0 ? { dependencyType: 'ss' } : {}), ...(hasard(3) === 0 ? { lagDays: 2 } : {}) }));
    const attendu = new Map(real.map((l) => [`${l.fromId} ${l.toId}`, `${l.dependencyType ?? 'fs'}${l.lagDays ?? 0}`]));
    const dates = new Map(items.map((x) => [x.id, x.fields['fin']]));
    let c = VIDE;
    for (let g = 0; g < 6; g += 1) {
      const liens = overlayLinks(real, c, 'p');
      const geste = hasard(4);
      if (geste === 0) {
        const [x, fin] = [un(items), un(['2027-01-01', '2027-03-05', '2027-02-02'])];
        c = setDates(c, x, { fin });
        dates.set(x.id, fin);
      } else if (geste === 1 && liens.length > 0) {
        const l = un(liens);
        c = removeLink(c, l.id);
        attendu.delete(`${l.fromId} ${l.toId}`);
      } else if (geste === 2 && liens.length > 0) {
        const [l, type, lag] = [un(liens), un(TYPES), hasard(3)];
        c = setTiming(c, real, l.id, { type, lag });
        attendu.set(`${l.fromId} ${l.toId}`, `${type}${lag}`);
      } else {
        const [a, b, dependencyType, lagDays] = [un(items).id, un(items).id, un(TYPES), hasard(3)];
        if (a === b || attendu.has(`${a} ${b}`)) continue;
        c = addLink(c, real, { id: `n${g}`, fromId: a, toId: b, dependencyType, lagDays });
        attendu.set(`${a} ${b}`, `${dependencyType}${lagDays}`);
      }
    }
    const vue = (x: VariantContent) => ({ liens: montres(real, x), fins: items.map((it) => overlayItem(it, x).fields['fin']) });
    expect(vue(c)).toEqual({ liens: [...attendu].map(([k, v]) => `${k} ${v}`).sort(), fins: items.map((it) => dates.get(it.id)) });
    const tous = changements(real, c);
    const pris = tous.filter(() => hasard(2) === 0);
    expect(vue(withChanges(withoutChanges(c, pris), pris, new Map()))).toEqual(vue(c));
    expect(changements(real, withoutChanges(c, tous))).toEqual([]);
  }
});

it('élément effacé pour de bon : la variante oublie ses dates et les liens essayés qui le touchent, l’autre étude son incertitude', () => {
  const garde = { id: 'n2', fromId: 'i2', toId: 'i3', dependencyType: 'fs' as const, lagDays: 0 };
  const content: VariantContent = {
    ...setDates(setDates(VIDE, items[0]!, { fin: '2027-03-01' }), items[1]!, { fin: '2027-03-02' }),
    added: [{ ...garde, id: 'n0', fromId: 'i0' }, { ...garde, id: 'n1', toId: 'i0' }, garde],
    removed: ['l10'],
  };
  const apres = JSON.parse(forgetItems({ kind: 'variant', content }, new Set(['i0']))) as VariantContent;
  expect([Object.keys(apres.items), apres.added, apres.removed]).toEqual([['i1'], [garde], ['l10']]);
  expect(DEFAULT_CHANCE.risks).toBe(true);
  const chance = { ...DEFAULT_CHANCE, target: '2027-05-01', items: { i0: 'high' as const, i1: 'low' as const } };
  expect(JSON.parse(forgetItems({ kind: 'chance', content: chance }, new Set(['i0'])))).toEqual({ ...chance, items: { i1: 'low' } });
});
