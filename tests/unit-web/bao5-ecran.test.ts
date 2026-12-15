/**
 * BAO-5 (UC-18) — écran : règles pures de l'onglet « Ressources » et de la fiche ressource (textes des parts et du reste, contrôle des
 * parts saisies, lignes du tableau des personnes avec et sans le droit des taux), et garde-fous lus dans les sources : aucune lecture
 * « pour voir », aucun mot d'évaluation. Le parcours réel est dans `tests/e2e/bao5-ressources.spec.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { ProjectResources } from '../../src/core/contracts/api/resources';
import cardSource from '../../src/renderer/features/resources/ResourceCardDialog.tsx?raw';
import tabSource from '../../src/renderer/features/resources/ResourcesTab.tsx?raw';
import messagesSource from '../../src/renderer/features/resources/resources-messages.ts?raw';
import readSource from '../../src/renderer/features/resources/resources-read.ts?raw';
import { resourcesFeature } from '../../src/renderer/features/resources';
import { checkDraft, costText, parseAmount, partsText, personRows, rateCellText, restText } from '../../src/renderer/features/resources/resources-messages';

const base: ProjectResources = {
  configured: true,
  unit: 'j',
  currency: '€',
  people: [{ personId: 'm', name: 'Marie Durand' }, { personId: 'p', name: 'Paul Petit' }],
  items: [
    { itemId: 'i1', ref: 'A-1', title: 'Serveurs', load: 10, person: 'Paul Petit', done: false, rest: 40, parts: [{ personId: 'm', name: 'Marie Durand', percent: 60 }] },
    { itemId: 'i2', ref: 'A-2', title: 'Câblage', load: 4, person: null, done: false, rest: 100, parts: [] },
    { itemId: 'i3', ref: 'A-3', title: 'Fini', load: 8, person: 'Marie Durand', done: true, rest: 100, parts: [] },
    { itemId: 'i4', ref: 'A-4', title: 'Retirée', load: 2, person: null, done: false, rest: 50, parts: [{ personId: null, name: null, percent: 50 }] },
  ],
  // Charge par personne rendue par le serveur. Volontairement **autre** que ce qu'un calcul d'écran tirerait des éléments ci-dessus
  // (qui donnerait Marie 6, Paul 4, sans ressource 6) : l'écran doit la recopier, jamais la recalculer.
  loads: [
    { personId: 'm', name: 'Marie Durand', load: 14.34 },
    { personId: 'p', name: 'Paul Petit', load: 3.66 },
    { personId: null, name: 'Zoé Externe', load: 2 },
    { personId: null, name: null, load: 5 },
  ],
  rateAccess: false,
  rates: null,
  cost: null,
};

describe('BAO-5 — textes de l’onglet « Ressources »', () => {
  it('parts : noms et pourcentages ; une personne retirée de la liste est dite ainsi ; aucune part : un tiret', () => {
    expect(partsText(base.items[0]!.parts)).toBe('Marie Durand 60 %');
    expect(partsText(base.items[3]!.parts)).toBe('personne retirée de la liste 50 %');
    expect(partsText([])).toBe('—');
  });
  it('reste : à la personne du champ « personne », sinon sans ressource ; rien à dire à 100 %', () => {
    expect(restText(40, 'Paul Petit')).toBe('40 % à Paul Petit (champ « personne »)');
    expect(restText(100, null)).toBe('100 % sans ressource');
    expect(restText(0, 'Paul Petit')).toBe('aucun reste');
  });
  it('taux d’une ligne : « 450 € par j », deux taux dits non appliqués, un tiret sans taux', () => {
    const entry = (amount: number, sourcePersonId = 'm') => ({ sourcePersonId, amount, currency: '€', unit: 'j', updatedAt: '2026-11-19T10:00:00.000Z', updatedBy: 'Marc' });
    expect(rateCellText({ personId: 'm', conflict: false, entries: [entry(450)] })).toBe('450 € par j');
    expect(rateCellText({ personId: 'm', conflict: true, entries: [entry(450), entry(300, 'x')] })).toBe('deux taux depuis une fusion, aucun appliqué');
    expect(rateCellText(undefined)).toBe('—');
  });
  it('coût : la charge sans taux est dite à côté du montant', () => {
    expect(costText({ cost: 2700, unratedLoad: 0 }, '€', 'j')).toBe('2 700 €');
    expect(costText({ cost: 2700, unratedLoad: 4 }, '€', 'j')).toBe('2 700 € (sur la charge qui a un taux ; 4 j sans taux)');
  });
  it('montant saisi à la française ; vide et illisible distingués', () => {
    expect(parseAmount(' 450,5 ')).toBe(450.5);
    expect(parseAmount('1 250')).toBe(1250);
    expect(parseAmount('')).toBeNull();
    for (const bad of ['abc', '-5', '4,5,6', '1e3']) expect(Number.isNaN(parseAmount(bad)), bad).toBe(true);
  });
});

describe('BAO-5 — contrôle des parts saisies', () => {
  it('60 % et 40 % : acceptées, total 100 % ; lignes vides ignorées', () => {
    expect(checkDraft([{ personId: 'm', percent: '60' }, { personId: '', percent: '' }, { personId: 'p', percent: '40' }])).toEqual({ ok: true, total: 100, parts: [{ personId: 'm', percent: 60 }, { personId: 'p', percent: 40 }] });
  });
  it('total 110 % : refusé à l’écran, avec le total', () => {
    expect(checkDraft([{ personId: 'm', percent: '60' }, { personId: 'p', percent: '50' }])).toEqual({ ok: false, total: 110, message: 'Le total des parts fait 110 % : il ne dépasse pas 100 %.' });
  });
  it('part sans personne, part illisible, nulle ou au-delà de 100, personne citée deux fois : refusées', () => {
    expect(checkDraft([{ personId: '', percent: '10' }]).ok).toBe(false);
    for (const percent of ['', 'abc', '0', '101']) expect(checkDraft([{ personId: 'm', percent }]).ok, percent).toBe(false);
    expect(checkDraft([{ personId: 'm', percent: '10' }, { personId: 'm', percent: '10' }]).ok).toBe(false);
  });
  it('aucune ligne remplie : accepté (retire les affectations)', () => {
    expect(checkDraft([{ personId: '', percent: '' }])).toEqual({ ok: true, total: 0, parts: [] });
  });
});

describe('BAO-5 — lignes du tableau des personnes', () => {
  it('sans le droit des taux : les lignes sont la charge par personne rendue par le serveur, recopiée telle quelle (aucun calcul d’écran) ; aucun taux, aucun coût', () => {
    const rows = personRows(base);
    expect(rows.map((r) => [r.key, r.label, r.personId, r.load])).toEqual([
      ['m', 'Marie Durand', 'm', 14.34],
      ['p', 'Paul Petit', 'p', 3.66],
      ['n:Zoé Externe', 'Zoé Externe', null, 2],
      ['-', 'Sans ressource', null, 5],
    ]);
    for (const r of rows) expect([r.rate, r.cost]).toEqual([undefined, null]);
    // Les éléments ne servent pas au calcul : sans eux, mêmes lignes.
    expect(personRows({ ...base, items: [] })).toEqual(rows);
    // Hors de la liste : un nom écrit sur un élément ; la charge sans ressource n'est pas dite « hors de la liste ».
    expect(rows.map((r) => r.outside)).toEqual([false, false, true, false]);
  });
  it('avec le droit : les lignes du coût rendu par le serveur, puis les personnes qui ont un taux sans charge', () => {
    const entry = { sourcePersonId: 'p', amount: 300, currency: '€', unit: 'j', updatedAt: '2026-11-19T10:00:00.000Z', updatedBy: 'Marc' };
    const rows = personRows({
      ...base,
      loads: [{ personId: 'm', name: 'Marie Durand', load: 6 }],
      rateAccess: true,
      rates: [{ personId: 'p', conflict: false, entries: [entry] }],
      cost: { configured: true, unit: 'j', currency: '€', items: [], notApplied: [], explanations: [], total: { load: 6, cost: 0, unratedLoad: 6 }, remaining: { load: 6, cost: 0, unratedLoad: 6 }, people: [{ personId: 'm', name: 'Marie Durand', load: 6, cost: 0, unratedLoad: 6, rate: null, notApplied: null, remaining: { load: 6, cost: 0, unratedLoad: 6 } }] },
    });
    expect(rows.map((r) => [r.label, r.load, r.cost, r.rate?.entries[0]?.amount])).toEqual([['Marie Durand', 6, { cost: 0, unratedLoad: 6 }, undefined], ['Paul Petit', null, null, 300]]);
  });
});

describe('BAO-5 — garde-fous lus dans les sources', () => {
  it('onglet « Ressources » : groupe pilotage, ordre 32, seulement si la méthode configure la charge', () => {
    const tab = resourcesFeature.projectTabs![0]!;
    expect([tab.key, tab.label, tab.order, tab.group]).toEqual(['resources', 'Ressources', 32, 'pilotage']);
    const ctx = (modules: Record<string, unknown> | undefined) => ({ method: { definition: { modules } } }) as never;
    expect(tab.isAvailable(ctx({ finance: { workload: {} } }))).toBe(true);
    expect(tab.isAvailable(ctx({ finance: { budget: {} } }))).toBe(false);
    expect(tab.isAvailable(ctx(undefined))).toBe(false);
    expect(resourcesFeature.sections ?? []).toEqual([]);
  });
  it('aucune lecture « pour voir » : toute lecture d’écran passe par `callIfAllowed` ou `permissionFor` ; `call` ne sert qu’aux deux écritures', () => {
    for (const [name, source] of [['ResourcesTab', tabSource], ['ResourceCardDialog', cardSource]] as const) {
      const direct = [...source.matchAll(/[^A-Za-z]call\('([a-zA-Z.]+)'/g)].map((m) => m[1]);
      expect(direct.every((m) => m === 'resources.assign' || m === 'resources.setRate'), `${name} : ${direct.join(', ')}`).toBe(true);
    }
    // L'onglet lit par `readProjectResources` : le droit d'abord (sans trace), l'appel seulement s'il est acquis.
    expect(tabSource).toContain('readProjectResources(projectId)');
    expect(tabSource).not.toContain("'resources.project'");
    expect(readSource).toContain("decisionFor('resources.project', projectId)");
    expect([...readSource.matchAll(/[^A-Za-z]call(?:For)?\(/g)]).toHaveLength(1);
    // L'écran ne calcule plus la charge : ni produit, ni arrondi dans les lignes des personnes.
    const rowsCode = messagesSource.slice(messagesSource.indexOf('export function personRows'));
    for (const sign of ['Math.round', '* p.percent', 'it.load', 'r.items']) expect(rowsCode, sign).not.toContain(sign);
    expect(cardSource).toContain("callIfAllowed('resources.person'");
    // D-328 : la capacité vient de la fiche (`resources.person`), plus de lecture du portefeuille.
    expect(cardSource).not.toContain('portfolio.capacities');
    expect(cardSource).toContain("callIfAllowed('finance.workload'");
  });
  it('aucun mot d’évaluation ni de comparaison entre personnes dans les écrans', () => {
    // Commentaires retirés : seuls le code et les textes affichés sont lus.
    const shown = `${tabSource}\n${cardSource}\n${messagesSource}\n${readSource}`
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .toLowerCase();
    for (const word of ['classement', 'performance', 'productivité', 'meilleur', 'rentab', 'évaluation de', 'palmarès', 'trop cher', 'moins cher']) expect(shown, word).not.toContain(word);
    // « Il ne note ni ne classe personne » est la seule mention, pour dire que l'écran ne le fait pas.
    expect(shown.match(/ne note ni ne classe personne/g)).toHaveLength(1);
  });
});
