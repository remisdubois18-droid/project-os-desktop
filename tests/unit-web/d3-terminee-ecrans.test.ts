/**
 * D3, étapes 3 et 4 : la case « Terminé » sur la carte du tableau et dans la fiche, rendu statique (modèle :
 * `d2a-kanban-ecrans.test.ts`). La marque est un repère du tableau (D-66) : jamais la couleur seule (titre barré, mot
 * « Terminée », date), aucune icône, nom accessible qui cite la carte, case avant le bouton d'ouverture, droits et repli de la
 * lecture refusée, aucun mot interne, aucune troncature.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { DONE_NOTE } from '../../src/core/domain/board-done';
import { KanbanCard, type KanbanCardProps } from '../../src/renderer/features/projects/views/KanbanCard';
import { ItemDoneView, KanbanDoneBox } from '../../src/renderer/features/projects/views/KanbanDoneBox';
import { DONE_BOX_LABEL, DONE_NOTE_TITLE, doneBoxName, doneCardGone, doneFailed } from '../../src/renderer/features/projects/views/kanban-done-messages';
import { KanbanColumnHeader } from '../../src/renderer/features/projects/views/KanbanColumnHeader';
import { KanbanFilterBar } from '../../src/renderer/features/projects/views/KanbanFilterBar';
import { EMPTY_FILTER, applyFilter, hiddenCardCount, isFilterActive, matchesFilter, type FilterEnv, type KanbanFilter } from '../../src/renderer/features/projects/views/kanban-filter';
import { filterSummary } from '../../src/renderer/features/projects/views/kanban-filter-messages';
import { alreadyContains } from '../../src/renderer/features/projects/views/kanban-limit-messages';
import { limitSentenceFor } from '../../src/renderer/features/projects/views/use-limit-guard';
import { doneAccess } from '../../src/renderer/features/projects/views/use-done-state';

const INTERNAL = /(?<![\p{L}\p{N}])(?:workflows?|transitions?|rangs?|revs?|clés?|identifiants?|builtin|wip|done|tags?|badges?|labels?)(?![\p{L}\p{N}])|\(s\)/iu;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ');
const noInternal = (s: string) => expect(text(s)).not.toMatch(INTERNAL);

const def = {
  objectTypes: [{ key: 'carte', label: 'Carte', pluralLabel: 'Cartes', traits: [], fields: [], roles: {} }],
  workflows: [],
  views: [{ key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['carte'] }],
} as unknown as MethodDefinition;
const item = { id: 'i1', ref: 'A-3', title: 'Peindre « le » mur', typeKey: 'carte', state: null, fields: {}, rev: 1 } as unknown as Item;

const base: KanbanCardProps = {
  item, def, column: {}, stateLabels: {}, dragging: false, overdue: false, dropSpot: undefined, readOnly: false, derogable: false,
  computedKeys: [], computed: undefined, onOpen: () => undefined, onDragStart: () => undefined, onDragEnd: () => undefined, onKeyDown: () => undefined, onDerogate: () => undefined,
};
const card = (o: Partial<KanbanCardProps> = {}) => renderToStaticMarkup(createElement('ul', null, createElement(KanbanCard, { ...base, ...o })));
const box = (over: Partial<NonNullable<NonNullable<KanbanCardProps['done']>['box']>> = {}) => ({ busy: false, error: null, onChange: () => undefined, onFocus: () => undefined, onBlur: () => undefined, ...over });
const AT = '2026-10-12T12:00:00Z';

describe('droits de la case (fonction pure)', () => {
  const yes = { read: 'yes', write: 'yes' } as const;
  it('compte qui lit et peut écrire : la case est proposée', () => expect(doneAccess({ readOnly: false, ...yes })).toEqual({ limited: false, canSet: true }));
  it('copie partielle ou projet clôturé, archivé, supprimé (lecture seule) : l’état se lit, jamais de case', () => expect(doneAccess({ readOnly: true, ...yes })).toEqual({ limited: false, canSet: false }));
  it('Valideur, Observateur, compte à lecture partielle (droit d’écrire refusé ou partiel) : pas de case', () => {
    for (const write of ['no', 'partial'] as const) expect(doneAccess({ readOnly: false, read: 'yes', write })).toEqual({ limited: false, canSet: false });
  });
  it('lecture refusée ou partielle : repli — ni case ni état', () => {
    for (const read of ['no', 'partial'] as const) expect(doneAccess({ readOnly: false, read, write: 'yes' })).toEqual({ limited: true, canSet: false });
  });
});

describe('la case sur la carte', () => {
  it('non terminée : case décochée avant le bouton d’ouverture, mot visible « Terminé », nom accessible qui cite la carte', () => {
    const html = card({ done: { isDone: false, doneAt: null, box: box() } });
    expect(html).toContain('type="checkbox"');
    expect(html).not.toMatch(/checked=""/);
    expect(html).toContain('aria-label="Terminé : A-3 — Peindre « le » mur"');
    expect(text(html)).toContain(DONE_BOX_LABEL);
    expect(html.indexOf('type="checkbox"')).toBeLessThan(html.indexOf('kanban-card-open'));
    expect(html).not.toContain('data-done="true"');
    expect(html).not.toMatch(/<svg|<img/);
  });
  it('terminée : cochée, accroche data-done, mot « Terminée » et date', () => {
    const html = card({ done: { isDone: true, doneAt: AT, box: box() } });
    expect(html).toContain('data-done="true"');
    expect(html).toMatch(/checked=""/);
    expect(text(html)).toContain('Terminée le 12/10/2026');
  });
  it('instant illisible ou non ISO strict : le mot « Terminée » seul', () => {
    for (const doneAt of ['Jan 1 2000', '12', '', 'x'.repeat(40), null]) {
      const html = card({ done: { isDone: true, doneAt, box: box() } });
      expect(text(html)).toContain('Terminée');
      expect(text(html), String(doneAt)).not.toMatch(/Terminée le/);
    }
  });
  it('écriture en cours : aria-busy, jamais disabled sur la case', () => {
    const html = card({ done: { isDone: false, doneAt: null, box: box({ busy: true }) } });
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toMatch(/<input[^>]*disabled/);
  });
  it('échec d’écriture : la phrase est près de la case', () => {
    const html = card({ done: { isDone: false, doneAt: null, box: box({ error: doneFailed('A-3', 'Cet élément est supprimé.') }) } });
    expect(text(html)).toContain('A-3 : la case n’a pas été enregistrée. Cet élément est supprimé.');
  });
  it('lecture seule (projet clôturé…) : le mot sans la case ; carte non terminée : rien', () => {
    const done = card({ done: { isDone: true, doneAt: AT, box: null } });
    expect(done).not.toContain('type="checkbox"');
    expect(text(done)).toContain('Terminée le 12/10/2026');
    expect(card({ done: { isDone: false, doneAt: null, box: null } })).not.toContain('kanban-card-done');
  });
  it('sans droit de lire ou type sans case (propriété absente) : le balisage d’avant, sans rien de neuf', () => {
    const html = card();
    expect(html).not.toMatch(/type="checkbox"|data-done|kanban-card-done/);
    expect(html).toContain('kanban-card-open');
  });
  it('carte terminée et en retard : « Terminée » et la pastille « En retard » s’affichent ensemble (la marque ne retire pas le retard)', () => {
    const html = card({ overdue: true, done: { isDone: true, doneAt: AT, box: box() } });
    expect(text(html)).toContain('Terminée');
    expect(text(html)).toContain('En retard');
    expect(html).toContain('is-overdue');
  });
  it('accroches existantes gardées', () => {
    const html = card({ done: { isDone: true, doneAt: AT, box: box() } });
    for (const hook of ['kanban-card', 'data-item-ref="A-3"', 'data-item-id="i1"', 'kanban-card-open', 'kanban-card-meta']) expect(html).toContain(hook);
  });
});

describe('la case seule et la fiche', () => {
  it('la case seule : nom accessible et mot visible', () => {
    const html = renderToStaticMarkup(createElement(KanbanDoneBox, { itemRef: 'B-1', title: 'Titre', done: true, busy: false, onChange: () => undefined }));
    expect(html).toContain('aria-label="Terminé : B-1 — Titre"');
    expect(html).toMatch(/checked=""/);
  });
  it('fiche : section « Terminé » avec la phrase « Repère sur le tableau… » et le même nom accessible', () => {
    const html = renderToStaticMarkup(createElement(ItemDoneView, { itemRef: 'A-3', title: 'Peindre', isDone: false, doneAt: null, box: box() }));
    expect(text(html)).toContain(DONE_NOTE_TITLE);
    expect(text(html)).toContain('Repère sur le tableau : cela ne change ni l’étape, ni l’avancement du projet.');
    expect(DONE_NOTE).toBe('Repère sur le tableau : cela ne change ni l’étape, ni l’avancement du projet.');
    expect(html).toContain('aria-label="Terminé : A-3 — Peindre"');
    expect(html).toContain('data-testid="item-done-section"');
  });
  it('fiche en lecture seule et terminée : le mot et la date sans la case', () => {
    const html = renderToStaticMarkup(createElement(ItemDoneView, { itemRef: 'A-3', title: 'Peindre', isDone: true, doneAt: AT, box: null }));
    expect(html).not.toContain('type="checkbox"');
    expect(text(html)).toContain('Terminée le 12/10/2026');
  });
});

describe('textes neufs : français clair, sans mot interne, sans troncature', () => {
  it('aucun mot interne ni points de suspension de troncature', () => {
    const all = [
      DONE_BOX_LABEL, DONE_NOTE_TITLE, DONE_NOTE, doneBoxName('A-3', 'Peindre'), doneFailed('A-3', 'Cet élément est supprimé.'), doneCardGone('A-3'),
      text(card({ done: { isDone: true, doneAt: AT, box: box() } })),
      text(renderToStaticMarkup(createElement(ItemDoneView, { itemRef: 'A-3', title: 'Peindre', isDone: true, doneAt: AT, box: box() }))),
    ];
    for (const t of all) {
      noInternal(t);
      expect(t).not.toContain('…');
    }
  });
  it('la phrase de la carte retirée par un autre poste dit où est revenu le focus', () => {
    expect(doneCardGone('A-3')).toBe('A-3 n’est plus sur ce tableau : le focus est revenu au bouton « Filtrer ».');
  });
});

/* ------------------------------------------------------------------------------------------------ Étape 4 */

const header = (o: Partial<Parameters<typeof KanbanColumnHeader>[0]> = {}) => renderToStaticMarkup(createElement(KanbanColumnHeader, { label: 'À faire', count: 5, ...o }));

describe('en-tête de colonne : « dont N terminées » et la limite qui ne compte pas les cartes terminées', () => {
  it('sans carte terminée : l’en-tête d’avant, à l’identique', () => {
    expect(text(header())).toContain('5');
    expect(text(header())).not.toContain('terminée');
    expect(header({ done: 0 })).toBe(header());
  });
  it('sans limite : le nombre de cartes reste, suivi de « dont 2 terminées »', () => {
    const html = header({ done: 2 });
    expect(text(html)).toContain('5 (dont 2 terminées)');
    expect(text(header({ done: 1 }))).toContain('5 (dont 1 terminée)');
  });
  it('avec une limite : « 3 cartes sur 5 (2 terminées non comptées) » ; l’état se juge sur les cartes comptées', () => {
    const html = header({ count: 5, total: 5, limit: 5, done: 2 });
    expect(text(html)).toContain('3 cartes sur 5 (2 terminées non comptées)');
    expect(html).toContain('data-limit-state="below"');
    const reached = header({ count: 7, total: 7, limit: 5, done: 2 });
    expect(text(reached)).toContain('5 cartes sur 5 : limite atteinte (2 terminées non comptées)');
    expect(reached).toContain('data-limit-state="reached"');
  });
  it('avec un filtre qui masque des cartes et une limite : les deux notions gardent leur mot', () => {
    expect(text(header({ count: 2, total: 5, limit: 5, done: 2 }))).toContain('2 affichées · 3 cartes sur 5 (2 terminées non comptées)');
  });
});

describe('fenêtre de limite : « terminées non comptées »', () => {
  it('la phrase qui dit ce que la valeur ferait ajoute « (terminées non comptées) » quand il y en a', () => {
    expect(alreadyContains(3, 3)).toBe('Cette colonne contient déjà 3 cartes : la limite sera signalée comme atteinte.');
    expect(alreadyContains(3, 3, 2)).toBe('Cette colonne contient déjà 3 cartes (terminées non comptées) : la limite sera signalée comme atteinte.');
    expect(alreadyContains(4, 3, 1)).toBe('Cette colonne contient déjà 4 cartes (terminées non comptées) : elle sera signalée comme dépassée.');
    expect(alreadyContains(2, 3, 5)).toBeNull();
  });
});

describe('confirmation avant d’ajouter : une carte terminée ne demande jamais de confirmation', () => {
  const cards = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('les cartes terminées ne comptent pas : colonne de 3 cartes dont 2 terminées, limite 2 → il reste de la place', () => {
    expect(limitSentenceFor({ label: 'À faire', cards, limit: 2, done: new Set(['a', 'b']) }, { id: 'z', ref: 'A-9' })).toBeNull();
  });
  it('sans carte terminée : la confirmation d’avant', () => {
    expect(limitSentenceFor({ label: 'À faire', cards, limit: 3 }, { id: 'z', ref: 'A-9' })).toContain('a déjà atteint sa limite');
  });
  it('une carte terminée qu’on ajoute ou déplace ne demande jamais de confirmation, même colonne pleine', () => {
    expect(limitSentenceFor({ label: 'À faire', cards, limit: 3 }, { id: 'z', ref: 'A-9', done: true })).toBeNull();
  });
});

describe('critère de filtre « Masquer les cartes terminées »', () => {
  const env = (done: string[], late: string[] = []): FilterEnv => ({ labelIdsOf: () => [], personOf: () => null, dueOf: () => null, late: new Set(late), today: '2026-10-29', doneIds: new Set(done) });
  const cardsOf = [{ id: 'a', ref: 'A-1', title: 'Peindre' }, { id: 'b', ref: 'A-2', title: 'Poncer' }, { id: 'c', ref: 'A-3', title: 'Peindre le toit' }];
  const hide: KanbanFilter = { ...EMPTY_FILTER, hideDone: true };
  it('le filtre vide n’a pas le critère ; le critère rend le filtre actif', () => {
    expect(EMPTY_FILTER).not.toHaveProperty('hideDone');
    expect(isFilterActive(EMPTY_FILTER)).toBe(false);
    expect(isFilterActive(hide)).toBe(true);
    expect(isFilterActive({ ...EMPTY_FILTER, hideDone: false })).toBe(false);
  });
  it('masque les cartes terminées, garde les autres', () => {
    expect(applyFilter(cardsOf, hide, env(['b'])).map((c) => c.id)).toEqual(['a', 'c']);
    expect(hiddenCardCount([{ cards: cardsOf }], hide, env(['b']))).toBe(1);
  });
  it('ET avec les autres critères', () => {
    const both: KanbanFilter = { ...hide, text: 'peindre' };
    expect(applyFilter(cardsOf, both, env(['a'])).map((c) => c.id)).toEqual(['c']);
    expect(matchesFilter(cardsOf[0]!, both, env([]))).toBe(true);
    expect(matchesFilter(cardsOf[1]!, both, env([]))).toBe(false);
  });
  it('sans l’ensemble des cartes terminées (lecture refusée) : le critère ne masque rien', () => {
    const noDone: FilterEnv = { labelIdsOf: () => [], personOf: () => null, dueOf: () => null, late: new Set(), today: '2026-10-29' };
    expect(applyFilter(cardsOf, hide, noDone)).toHaveLength(3);
  });
  it('le critère « En retard » ne change pas : une carte terminée en retard reste en retard', () => {
    const overdue: KanbanFilter = { ...EMPTY_FILTER, overdue: true };
    expect(applyFilter(cardsOf, overdue, env(['a'], ['a', 'b'])).map((c) => c.id)).toEqual(['a', 'b']);
    expect(applyFilter(cardsOf, overdue, env([], ['a', 'b'])).map((c) => c.id)).toEqual(['a', 'b']);
  });
  it('le résumé du bandeau nomme le critère', () => {
    const parts = { text: '', labels: [], noLabel: false, people: [], noPerson: false, overdue: false, thisWeek: false };
    expect(filterSummary({ ...parts, hideDone: true })).toBe('cartes terminées masquées');
    expect(filterSummary({ ...parts, text: 'toit', hideDone: true })).toBe('texte « toit » · cartes terminées masquées');
    expect(filterSummary(parts)).toBe('');
  });
});

describe('barre du filtre : critère et compteur', () => {
  const bar = (o: Partial<Parameters<typeof KanbanFilterBar>[0]> = {}) =>
    renderToStaticMarkup(createElement(KanbanFilterBar, { filter: EMPTY_FILTER, onChange: () => undefined, labels: [], people: [], hidden: 0, defaultOpen: true, ...o }));
  it('le critère est proposé quand le compte lit les marques ; absent sinon (lecture refusée)', () => {
    const yes = bar({ doneInfo: { done: 2, total: 5 } });
    expect(yes).toContain('data-testid="kanban-filter-hide-done"');
    expect(text(yes)).toContain('Masquer les cartes terminées');
    const no = bar();
    expect(no).not.toContain('kanban-filter-hide-done');
    expect(text(no)).not.toContain('terminée');
  });
  it('le compteur « N cartes terminées sur M » est près du bouton « Filtrer » ; rien sans carte terminée', () => {
    expect(text(bar({ doneInfo: { done: 2, total: 5 }, defaultOpen: false }))).toContain('2 cartes terminées sur 5');
    expect(text(bar({ doneInfo: { done: 1, total: 5 }, defaultOpen: false }))).toContain('1 carte terminée sur 5');
    expect(bar({ doneInfo: { done: 0, total: 5 }, defaultOpen: false })).not.toContain('kanban-done-count');
    expect(bar({ defaultOpen: false })).not.toContain('kanban-done-count');
  });
  it('filtre actif : le bandeau dit combien de cartes sont masquées et nomme le critère', () => {
    const html = bar({ filter: { ...EMPTY_FILTER, hideDone: true }, hidden: 2, doneInfo: { done: 2, total: 5 }, defaultOpen: false });
    expect(text(html)).toContain('2 cartes masquées par le filtre');
    expect(text(html)).toContain('cartes terminées masquées');
    expect(html).toContain('data-testid="kanban-filter-clear"');
  });
  it('aucun mot interne dans les textes neufs', () => {
    noInternal(bar({ doneInfo: { done: 2, total: 5 } }));
    noInternal(header({ done: 2, limit: 5, total: 5 }));
  });
});
