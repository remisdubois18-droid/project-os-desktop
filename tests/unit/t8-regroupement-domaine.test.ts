/** T8b — règle unique de regroupement des cartes : par responsable, par étiquette, par colonne ; ordre, « sans … », aucun groupe vide, données hostiles. */
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { distinctCount, groupByPeople, groupCards, type GroupLabel } from '../../src/core/domain/card-groups';
import { citedPeople, labelInSentence, peopleGroupFields, withoutField } from '../../src/core/domain/people-groups';
import { sortLabels } from '../../src/core/domain/labels';

const cards = (n: number) => Array.from({ length: n }, (_, k) => ({ id: `c${k + 1}` }));

describe('par responsable', () => {
  const owners: Record<string, string | null> = { c1: 'Marie', c2: 'Zoé', c3: null, c4: 'Marie', c5: '   ' };
  const people = ['Marie', 'Zoé']; // ordre déjà donné par `peopleIn`
  it('range les cartes dans l’ordre des responsables reçus, « sans responsable » en dernier', () => {
    const g = groupCards({ cards: cards(5), by: 'assignee', personOf: (id) => owners[id] ?? null, people });
    expect(g.map((x) => [x.label, x.ids, x.none])).toEqual([['Marie', ['c1', 'c4'], false], ['Zoé', ['c2'], false], ['', ['c3', 'c5'], true]]);
  });
  it('l’ordre reçu est rendu tel quel, sans réordonner', () => {
    const g = groupCards({ cards: cards(5), by: 'assignee', personOf: (id) => owners[id] ?? null, people: ['Zoé', 'Marie'] });
    expect(g.map((x) => x.label).slice(0, 2)).toEqual(['Zoé', 'Marie']);
  });
  it('aucun groupe vide : un responsable de la liste sans carte n’existe pas', () => {
    const g = groupCards({ cards: cards(1), by: 'assignee', personOf: () => 'Marie', people: ['Anne', 'Marie', 'Zoé'] });
    expect(g.map((x) => x.label)).toEqual(['Marie']);
  });
  it('type sans rôle de responsable : tout est « sans responsable »', () => {
    const g = groupCards({ cards: cards(3), by: 'assignee', personOf: () => null, people: [] });
    expect(g).toHaveLength(1);
    expect(g[0]!.none).toBe(true);
    expect(g[0]!.ids).toEqual(['c1', 'c2', 'c3']);
  });
  it('un responsable absent de la liste reçue est tout de même rangé (jamais perdu)', () => {
    const g = groupCards({ cards: cards(2), by: 'assignee', personOf: (id) => (id === 'c1' ? 'Léo' : 'Marie'), people: ['Marie'] });
    expect(g.map((x) => x.label)).toEqual(['Marie', 'Léo']);
  });
});

describe('par étiquette', () => {
  const l = (id: string, name: string): GroupLabel => ({ id, name });
  const labels = sortLabels([l('b', 'Budget'), l('a', 'Admin'), l('u', 'Urgent')]);
  const assigned: Record<string, GroupLabel[]> = { c1: [l('u', 'Urgent'), l('a', 'Admin')], c2: [l('a', 'Admin')], c3: [] };
  const g = groupCards({ cards: cards(3), by: 'label', labelsOf: (id) => assigned[id] ?? [], labels });
  it('deux étiquettes : la carte est dans deux groupes, l’ordre est celui des étiquettes reçues, « sans étiquette » en dernier', () => {
    expect(g.map((x) => [x.label, x.ids, x.none])).toEqual([['Admin', ['c1', 'c2'], false], ['Urgent', ['c1'], false], ['', ['c3'], true]]);
  });
  it('un seul décompte des éléments distincts', () => {
    expect(g.reduce((n, x) => n + x.ids.length, 0)).toBe(4);
    expect(distinctCount(g)).toBe(3);
  });
  it('aucun groupe vide : « Budget » n’existe pas faute de carte', () => {
    expect(g.some((x) => x.label === 'Budget')).toBe(false);
  });
  it('pose vers une étiquette inexistante ou en double, plus de 10 étiquettes : ignorées ou comptées une fois', () => {
    const many = Array.from({ length: 14 }, (_, k) => l(`x${k}`, `Étiquette ${k}`));
    const r = groupCards({
      cards: cards(2),
      by: 'label',
      labels: many,
      labelsOf: (id) => (id === 'c1' ? [...many, many[0]!, l('fantome', 'Fantôme')] : [l('fantome', 'Fantôme')]),
    });
    expect(r.filter((x) => !x.none)).toHaveLength(14);
    expect(r[0]!.ids).toEqual(['c1']);
    expect(r.some((x) => x.label === 'Fantôme')).toBe(false);
    expect(r[r.length - 1]).toMatchObject({ none: true, ids: ['c2'] });
    expect(distinctCount(r)).toBe(2);
  });
});

describe('par colonne', () => {
  const columns = [
    { id: 'k1', label: 'À faire', cardIds: ['c1', 'c3'] },
    { id: 'k2', label: 'En cours', cardIds: ['c2'] },
    { id: 'k3', label: 'Vide', cardIds: [] },
  ];
  it('les colonnes dans leur ordre, une colonne sans carte n’existe pas, les cartes hors colonne en dernier', () => {
    const g = groupCards({ cards: cards(4), by: 'column', columns });
    expect(g.map((x) => [x.label, x.ids, x.none])).toEqual([['À faire', ['c1', 'c3'], false], ['En cours', ['c2'], false], ['', ['c4'], true]]);
  });
  it('la colonne provisoire « Cartes » porte toutes les cartes', () => {
    const g = groupCards({ cards: cards(2), by: 'column', columns: [{ id: '', label: 'Cartes', cardIds: ['c1', 'c2'] }] });
    expect(g).toEqual([{ key: '', label: 'Cartes', ids: ['c1', 'c2'], none: false }]);
  });
  it('rangement vers une colonne absente : « dans aucune colonne » ; une carte en deux colonnes compte une fois', () => {
    const g = groupCards({ cards: cards(2), by: 'column', columns: [{ id: 'k1', label: 'A', cardIds: ['c1', 'fantome'] }, { id: 'k2', label: 'B', cardIds: ['c1'] }] });
    expect(g.map((x) => [x.label, x.ids])).toEqual([['A', ['c1']], ['', ['c2']]]);
  });
  it('un identifiant de colonne répété ne crée pas deux groupes', () => {
    const g = groupCards({ cards: cards(1), by: 'column', columns: [{ id: 'k', label: 'A', cardIds: ['c1'] }, { id: 'k', label: 'A', cardIds: [] }] });
    expect(g).toHaveLength(1);
  });
});

describe('noms, données hostiles et propriétés', () => {
  it('intitulés coupés par la fonction idempotente : 60, 61 signes, accents', () => {
    const sixty = 'é'.repeat(60);
    const names = [sixty, `${sixty}x`, `${'é'.repeat(40)}`, ' espaces '];
    for (const name of names) {
      const g = groupCards({ cards: cards(1), by: 'assignee', personOf: () => name, people: [name] });
      const label = g[0]!.label;
      expect(cutColumnName(label)).toBe(label);
      expect(label.length).toBeLessThanOrEqual(60);
    }
    expect(groupCards({ cards: cards(1), by: 'assignee', personOf: () => `${sixty}x`, people: [`${sixty}x`] })[0]!.label).toBe(sixty);
  });
  it('responsable de 10 000 signes, caractères de contrôle et bidirectionnels : rangés, intitulé coupé', () => {
    const hostile = `‮${'x'.repeat(10_000)}\u0007`;
    const g = groupCards({ cards: cards(1), by: 'assignee', personOf: () => hostile, people: [hostile] });
    expect(g).toHaveLength(1);
    expect(g[0]!.label.length).toBeLessThanOrEqual(60);
    expect(g[0]!.ids).toEqual(['c1']);
  });
  it('ne modifie rien de ce qu’elle reçoit', () => {
    const input = { cards: cards(3), by: 'column' as const, columns: [{ id: 'k', label: 'A', cardIds: ['c1', 'c2'] }] };
    const before = JSON.stringify(input);
    groupCards(input);
    expect(JSON.stringify(input)).toBe(before);
  });
  it('500 cartes : rapide et juste', () => {
    const many = cards(500);
    const t0 = Date.now();
    const g = groupCards({ cards: many, by: 'assignee', personOf: (id) => `P${Number(id.slice(1)) % 7}`, people: ['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6'] });
    expect(distinctCount(g)).toBe(500);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
  it('cartes en double dans l’entrée : comptées une fois', () => {
    const g = groupCards({ cards: [{ id: 'c1' }, { id: 'c1' }], by: 'assignee', personOf: () => 'A', people: ['A'] });
    expect(g[0]!.ids).toEqual(['c1']);
  });
  it('ne lit ni l’heure ni la base, et n’importe rien du renderer', async () => {
    const { readFileSync } = await import('node:fs');
    const t = readFileSync('src/core/domain/card-groups.ts', 'utf8');
    expect(t.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/new Date\(|Date\.now|from '\.\.\/\.\.\/renderer/);
    expect(t).not.toMatch(/renderer/);
  });
});

describe('par champ « Plusieurs personnes » (D-613)', () => {
  const type = (key: string, label: string, ...fields: object[]) => ({ key, label, fields });
  const people = { key: 'equipe', label: 'Participants', type: 'people' };
  const method = (...objectTypes: object[]) => ({ objectTypes }) as unknown as MethodDefinition;
  it('chaque champ de ce genre est proposé une fois, dans l’ordre de la méthode, et lui seul', () => {
    const def = method(type('action', 'Action', people, { key: 'resp', label: 'Pilote', type: 'person' }), type('autre', 'Autre', { ...people, label: 'Équipe' }));
    expect(peopleGroupFields(def, ['autre', 'action', 'absent'])).toEqual([{ key: 'field:equipe', label: 'Participants' }]);
    expect(peopleGroupFields(def, [])).toEqual([]);
  });
  it('deux choix ne portent jamais le même nom', () => {
    const def = method(type('action', 'Action', people, { key: 'resp', label: 'Responsable', type: 'people' }), type('lot', 'Lot', { ...people, key: 'invites' }));
    expect(peopleGroupFields(def, ['action', 'lot']).map((f) => f.label)).toEqual(['Participants (Action)', 'Responsable (Action)', 'Participants (Lot)']);
  });
  it('un élément est sous chaque personne, une fois ; ordre alphabétique ; personne en dernier ; compté une fois', () => {
    const def = method(type('action', 'Action', people), type('solo', 'Solo', { ...people, type: 'person' }), type('note', 'Note', { ...people, type: 'longtext' }), type('choix', 'Choix', { ...people, type: 'enum' }));
    const cards = [
      { id: 'a', typeKey: 'action', fields: { equipe: ['Zoé', 'Élise', ' Zoé '] } },
      { id: 'b', typeKey: 'action', fields: { equipe: ['Zoé'] } },
      { id: 'c', typeKey: 'action', fields: {} },
      { id: 'd', typeKey: 'solo', fields: { equipe: 'Fanny' } },
      // Même clé, mais ni un texte ni un choix n'est une personne.
      { id: 'e', typeKey: 'note', fields: { equipe: 'Un texte\nsur deux lignes' } },
      { id: 'f', typeKey: 'choix', fields: { equipe: 'interne' } },
    ];
    const groups = groupByPeople(cards, (c) => citedPeople(def, c, 'equipe'));
    expect(groups.map((g) => [g.label, g.ids.join(''), g.none])).toEqual([['Élise', 'a', false], ['Fanny', 'd', false], ['Zoé', 'ab', false], ['', 'cef', true]]);
    expect(distinctCount(groups)).toBe(6);
  });
  it('un sigle garde ses majuscules au milieu d’une phrase', () => {
    expect([labelInSentence('Participants'), labelInSentence('À prévenir'), labelInSentence('MOA et partenaires'), withoutField('MOA')]).toEqual(['participants', 'à prévenir', 'MOA et partenaires', 'Sans MOA']);
  });
});
