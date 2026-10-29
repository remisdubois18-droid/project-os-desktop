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
