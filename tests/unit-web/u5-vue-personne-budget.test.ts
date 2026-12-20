/**
 * Audit du 18/12/2026, chantier U5 — rendu (`react-dom/server`) de l'en-tête de l'onglet Budget (TRV-11 : case « Budget du projet »,
 * phrase du reste, phrase de l'état vide) à partir du vrai calcul (`computeBudget`), et filtre « éléments ouverts d'une personne »
 * (TRV-06 : nom et autres écritures, aucune autre personne). Seul `useQuery` est remplacé : aucun appel au serveur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { CockpitEntry } from '../../src/core/domain/cockpit';

let current: unknown = null;
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: current, error: null, loading: false, reload: () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { computeBudget, resolveFinanceConfig, withRecommendedFinance } = await import('../../src/core/finance');
const { simpleMethod_1_3_0: simpleMethod } = await import('../../src/core/methods/builtin');
const { BudgetTab } = await import('../../src/renderer/features/finance/BudgetTab');
const { parseEnvelope } = await import('../../src/renderer/features/finance/BudgetHeadline');
const { personWork } = await import('../../src/renderer/features/my-work/PersonWork');

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.u5.ecran', version: '1.0.0' });

function line(ref: string, fields: FieldValues): Item {
  return {
    id: `id-${ref}`,
    projectId: 'p',
    typeKey: 'ligne_budgetaire',
    ref,
    title: `Ligne ${ref}`,
    state: 'demande',
    fields,
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
  } as unknown as Item;
}

function render(items: Item[], project: FieldValues = {}, status = 'active'): string {
  current = computeBudget(def, resolveFinanceConfig(def), items, project);
  const ctx = { project: { id: 'p', rev: 1, status, methodKey: def.key, fields: project }, method: { definition: def }, openItem: () => undefined, createItem: () => undefined } as never;
  return renderToStaticMarkup(createElement(BudgetTab, { ctx })).replace(/[\u00a0\u202f]/g, ' ');
}

describe('onglet Budget : case « Budget du projet » et phrase du reste (TRV-11)', () => {
  it('état vide : la case est proposée et une phrase dit que le prévu est la somme des lignes', () => {
    const html = render([]);
    expect(html).toContain('data-finance="budget-du-projet"');
    expect(html).toContain('Non renseigné');
    expect(html).toContain('Saisir le budget du projet');
    expect(html).toContain('Champ « Enveloppe budgétaire » de la fiche du projet.');
    expect(html).toContain('Le prévu est la somme des lignes budgétaires : ajoutez une ligne par dépense prévue.');
    expect(html).not.toContain('data-finance="phrase-reste"');
  });

  it('budget du projet saisi, sans ligne : la phrase du reste paraît déjà', () => {
    const html = render([], { enveloppe_budgetaire: 50000 });
    expect(html).toContain('50 000 €');
    expect(html).toContain('Modifier le budget du projet');
    expect(html).toContain('il reste 50 000 € sur le budget du projet.');
  });

  it('avec des lignes : la phrase en tête, avant les totaux ; un seul bouton bleu sur la page (D-434)', () => {
    const html = render([line('B-1', { montant_prevu: 30000, montant_engage: 12000 })], { enveloppe_budgetaire: 50000 });
    expect(html).toContain('Budget du projet 50 000 €, prévu 30 000 €, déjà commandé 12 000 € : il reste 38 000 € sur le budget du projet.');
    expect(html.indexOf('data-finance="phrase-reste"')).toBeLessThan(html.indexOf('class="finance-kpis"'));
    expect(html.match(/btn-primary/g)?.length).toBe(1);
  });

  it('projet clôturé : la case se lit, sans bouton pour la modifier', () => {
    const html = render([line('B-1', { montant_prevu: 30000 })], { enveloppe_budgetaire: 50000 }, 'closed');
    expect(html).toContain('data-finance="budget-du-projet"');
    expect(html).not.toContain('Modifier le budget du projet');
  });

  it('saisie du montant : chiffres, espaces, virgule ou point et « € » final acceptés ; vide efface ; négatif, texte, hexadécimal ou exposant refusés', () => {
    expect(parseEnvelope('50 000')).toBe(50000);
    expect(parseEnvelope('1 234,5')).toBe(1234.5);
    expect(parseEnvelope('')).toBeNull();
    expect(parseEnvelope('-3')).toBeUndefined();
    expect(parseEnvelope('beaucoup')).toBeUndefined();
    expect(parseEnvelope('0x1A')).toBeUndefined();
    expect(parseEnvelope('1e5')).toBeUndefined();
    expect(parseEnvelope('50 000 €')).toBe(50000);
    expect(parseEnvelope('12.5')).toBe(12.5);
  });
});

describe('éléments ouverts d’une personne, tous projets (TRV-06)', () => {
  const entry = (id: string, assignee: string | null): CockpitEntry => ({ id, ref: id, title: id, typeLabel: 'Action', stateLabel: null, date: null, assignee });
  const project = (id: string, open: CockpitEntry[]) =>
    ({ project: { id, name: id }, overdue: [], decisions: [], meetings: [], proposals: [], skipped: [], failed: id === 'P2' ? ['items.list'] : [], open }) as never;
  const work = {
    today: '2026-12-18',
    weekEnd: '2026-12-24',
    activeCount: 2,
    projects: [project('P1', [entry('A-1', 'Thomas Girard'), entry('A-2', 'Élodie Perrin'), entry('A-3', null)]), project('P2', [entry('A-9', 'T. Girard'), entry('A-10', 'Thomas Girardin')])],
  };
  const dir = { people: [{ id: 'x', name: 'Thomas Girard', aliases: ['T. Girard'] }] } as never;

  it('garde les éléments au nom de la personne et à ses autres écritures, dans chaque projet ; rien d’autre', () => {
    const w = personWork(work as never, 'Thomas Girard', dir);
    expect(w.projects.map((p) => (p.open ?? []).map((e) => e.ref))).toEqual([['A-1'], ['A-9']]);
    // États de lecture gardés : la liste dit encore qu'un projet a été lu en partie.
    expect(w.projects[1]!.failed).toEqual(['items.list']);
  });

  it('sans liste des personnes lisible : le nom exact seul', () => {
    expect(personWork(work as never, 'Thomas Girard', null).projects.map((p) => (p.open ?? []).map((e) => e.ref))).toEqual([['A-1'], []]);
  });
});
