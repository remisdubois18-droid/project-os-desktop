/**
 * TL3, étape 2b (UC-16 ; D-66, D-84) — la barre du filtre complet (rendu statique, aucun `.tsx` importé hors `react-dom/server`
 * côté essai : le composant est rendu, pas lu) et l'environnement commun du filtre (`computeFilterContext`, pur) : « En retard »
 * est celui du tableau, la marque non lisible ne masque rien, « Mes cartes » compare le nom exact.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { boardMethod_1_2_0 } from '../../src/core/methods/builtin';
import { KanbanFilterBar, type KanbanFilterBarProps } from '../../src/renderer/features/projects/views/KanbanFilterBar';
import { EMPTY_FILTER, applyFilter, type KanbanFilter } from '../../src/renderer/features/projects/views/kanban-filter';
import { FILTER_BUTTON, FILTER_NOTE, FILTER_TEXT, FILTER_TITLE, SHARED_FILTER_NOTE, sharedFilterSummary } from '../../src/renderer/features/projects/views/kanban-filter-messages';
import { computeFilterContext } from '../../src/renderer/features/projects/views/use-shared-filter';

const text = (html: string) => html.replace(/<[^>]+>/g, ' ');
const f = (o: Partial<KanbanFilter>): KanbanFilter => ({ ...EMPTY_FILTER, ...o });
const bar = (o: Partial<KanbanFilterBarProps> = {}) =>
  renderToStaticMarkup(createElement(KanbanFilterBar, { filter: EMPTY_FILTER, onChange: () => undefined, labels: [], people: ['Marie'], hidden: 0, defaultOpen: true, ...o }));

describe('barre : rendu de D2A inchangé sans les propriétés neuves', () => {
  it('texte, titre et note de D2A conservés quand rien n’est demandé', () => {
    const t = text(bar());
    expect(t).toContain(FILTER_TITLE);
    expect(t).toContain(FILTER_TEXT);
    expect(t).toContain(FILTER_NOTE);
    expect(t).not.toContain('Mes cartes');
    expect(t).not.toContain('Seulement les terminées');
  });
  it('identifiants existants conservés', () => {
    const html = bar({ doneInfo: { done: 1, total: 3 } });
    for (const id of ['kanban-filter-overdue', 'kanban-filter-week', 'kanban-filter-hide-done', 'kanban-filter-text']) expect(html, id).toContain(id);
  });
});

describe('barre du filtre complet (filtre commun)', () => {
  const full = (o: Partial<KanbanFilterBarProps> = {}) => bar({ shared: true, what: 'cartes', me: 'Marie', doneInfo: { done: 1, total: 3 }, ...o });
  it('toutes les plages d’échéance, en cases à cocher, avec leur aide', () => {
    const html = full();
    for (const id of ['kanban-filter-none', 'kanban-filter-overdue', 'kanban-filter-today', 'kanban-filter-days7', 'kanban-filter-week', 'kanban-filter-month']) {
      expect(html, id).toMatch(new RegExp(`type="checkbox"[^>]*data-testid="${id}"`));
    }
    const t = text(html);
    for (const phrase of ['Sans échéance', 'En retard', 'Aujourd’hui', 'Dans les 7 jours', 'Aujourd’hui et les six jours suivants', 'Cette semaine', 'Ce mois-ci', 'Du premier au dernier jour du mois en cours.']) expect(t, phrase).toContain(phrase);
  });
  it('mots, note de session, « Mes cartes » avec le nom', () => {
    const t = text(full());
    expect(t).toContain('Mots (titre, référence ou description)');
    expect(t).toContain('Tous les mots doivent y figurer, sans tenir compte des majuscules ni des accents.');
    expect(t).toContain(SHARED_FILTER_NOTE('cartes'));
    expect(t).toContain('Mes cartes (responsable : Marie)');
  });
  it('« Mes cartes » absent quand le nom n’est pas connu', () => {
    expect(text(full({ me: null }))).not.toContain('Mes cartes');
    expect(text(full({ me: undefined }))).not.toContain('Mes cartes');
  });
  it('terminées : « toutes / seulement / masquer » quand la marque est lisible ; absent sinon', () => {
    const t = text(full());
    expect(t).toContain('Masquer les cartes terminées');
    expect(t).toContain('Seulement les terminées');
    expect(full()).toContain('kanban-filter-done-only');
    const none = full({ doneInfo: null });
    expect(none).not.toContain('kanban-filter-hide-done');
    expect(none).not.toContain('kanban-filter-done-only');
  });
  it('un fieldset avec légende par groupe, ni select ni bouton radio', () => {
    const html = full();
    expect(html).not.toContain('<select');
    expect(html).not.toContain('type="radio"');
    for (const id of ['kanban-filter-due', 'kanban-filter-done', 'kanban-filter-people']) expect(html, id).toMatch(new RegExp(`<fieldset[^>]*data-testid="${id}"[^>]*><legend>`));
  });
  it('le nom de ce qui est filtré est un paramètre : « éléments » pour la Liste, le Calendrier et le Planning', () => {
    const t = text(full({ what: 'éléments', filter: f({ text: 'x' }), hidden: 3 }));
    expect(t).toContain('Filtrer les éléments');
    expect(t).toContain('3 éléments masqués par le filtre');
    expect(t).toContain(SHARED_FILTER_NOTE('éléments'));
    expect(t).not.toContain('Filtrer les cartes');
  });
  it('la note dit la vérité : gardé pendant la session, quatre vues, l’export se choisit (TL3C, P5)', () => {
    const n = SHARED_FILTER_NOTE('cartes');
    expect(n).toContain('Le filtre ne change aucune donnée : il cache seulement des cartes sur cet écran.');
    expect(n).toContain('tant que l’application reste ouverte et que vous restez dans ce projet');
    expect(n).toContain('le Kanban, la Liste, le Calendrier et le Planning');
    expect(n).toContain('À l’export, vous choisissez : tout, ou seulement ce qui est affiché.');
    expect(n).not.toContain('n’en tient pas compte');
  });
  it('cases cochées selon le filtre ; « Effacer le filtre » actif', () => {
    const html = full({ filter: f({ due: ['today', 'month'], mine: true, doneOnly: true }) });
    expect(html).toMatch(/data-testid="kanban-filter-today"[^>]*checked/);
    expect(html).toMatch(/data-testid="kanban-filter-month"[^>]*checked/);
    expect(html).toMatch(/data-testid="kanban-filter-mine"[^>]*checked/);
    expect(html).toMatch(/data-testid="kanban-filter-done-only"[^>]*checked/);
    expect(html).not.toMatch(/data-testid="kanban-filter-days7"[^>]*checked/);
  });
  it('le bandeau nomme les nouveaux critères', () => {
    const s = sharedFilterSummary({ text: 'rapport budget', labels: [], noLabel: false, people: [], noPerson: false, ranges: ['none', 'days7'], done: 'only', mine: true });
    expect(s).toContain('mots « rapport budget »');
    expect(s).toContain('échéance : sans échéance ou dans les 7 jours');
    expect(s).toContain('seulement les cartes terminées');
    expect(s).toContain('mes cartes');
    expect(sharedFilterSummary({ text: '', labels: [], noLabel: false, people: [], noPerson: false, ranges: [], done: 'all', mine: false })).toBe('');
  });
  it('le bouton « Filtrer » reste', () => {
    expect(text(full({ defaultOpen: false }))).toContain(FILTER_BUTTON);
  });
});

/* ------------------------------------------------------------------------------- Environnement commun */
const def = boardMethod_1_2_0;
const typeKey = 'carte';
const item = (n: number, fields: Record<string, unknown>, extra: Partial<Item> = {}): Item =>
  ({ id: `i${n}`, projectId: 'p', typeKey, ref: `C-${n}`, title: `Carte ${n}`, state: null, fields, phase: null, origin: 'manual', createdAt: 't', createdBy: 'x', updatedAt: 't', updatedBy: 'x', rev: 1, deletedAt: null, ...extra }) as Item;

describe('environnement commun du filtre (computeFilterContext)', () => {
  const dateKey = 'echeance';
  const assigneeKey = 'responsable';
  const items = [item(1, { [dateKey]: '2026-10-01', [assigneeKey]: 'Marie' }), item(2, { [dateKey]: '2099-01-01', [assigneeKey]: 'Paul' }), item(3, {})];
  const base = { def, items, allItems: items, assignments: [], today: '2026-10-30', doneRows: [], doneLimited: false, doneReady: true, me: 'Marie' as string | null };

  it('« En retard » est celui du tableau : l’échéance passée d’une carte sans étapes compte', () => {
    const c = computeFilterContext(base);
    expect(c.lateOnBoard.has('i1')).toBe(true);
    expect(c.lateOnBoard.has('i2')).toBe(false);
    expect(applyFilter(items, f({ overdue: true }), c.env).map((i) => i.id)).toEqual(['i1']);
  });
  it('la marque non lisible (refusée ou en chargement) ne masque rien et ne retient pas « en retard » par la date', () => {
    for (const o of [{ doneLimited: true }, { doneReady: false }]) {
      const c = computeFilterContext({ ...base, ...o });
      expect(c.env.doneIds).toBeUndefined();
      expect(applyFilter(items, f({ doneOnly: true }), c.env)).toHaveLength(3);
      expect(applyFilter(items, f({ hideDone: true }), c.env)).toHaveLength(3);
      expect(c.datePassed.size).toBe(0);
    }
  });
  it('marque lisible : seulement terminées / masquer les terminées', () => {
    const c = computeFilterContext({ ...base, doneRows: [{ itemId: 'i2', doneAt: 't', doneBy: 'x' }] as never });
    expect(applyFilter(items, f({ doneOnly: true }), c.env).map((i) => i.id)).toEqual(['i2']);
    expect(applyFilter(items, f({ hideDone: true }), c.env).map((i) => i.id)).toEqual(['i1', 'i3']);
  });
  it('« Mes cartes » : nom exact ; nom inconnu : le critère ne masque rien', () => {
    expect(applyFilter(items, f({ mine: true }), computeFilterContext(base).env).map((i) => i.id)).toEqual(['i1']);
    expect(applyFilter(items, f({ mine: true }), computeFilterContext({ ...base, me: 'marie' }).env)).toHaveLength(0);
    expect(applyFilter(items, f({ mine: true }), computeFilterContext({ ...base, me: null }).env)).toHaveLength(3);
  });
  it('la description est cherchée seulement par le champ du rôle description', () => {
    const withDesc = [item(1, { description: 'chiffrage détaillé' }), item(2, { echeance: '2026-11-01' })];
    const c = computeFilterContext({ ...base, items: withDesc, allItems: withDesc });
    expect(applyFilter(withDesc, f({ text: 'chiffrage' }), c.env).map((i) => i.id)).toEqual(['i1']);
  });
});
