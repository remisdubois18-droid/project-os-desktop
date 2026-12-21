/**
 * SM-15 — écran de la criticité du projet (`FieldsEditor` avec la prop `criticality`, `CriticalityEditor`). Rendu réel par
 * `react-dom/server` : ce que la personne lit, sans interaction (les interactions, au clavier seul, sont jouées par
 * `tests/e2e/sm15-criticite.spec.ts`). Seul essai du lot qui importe un module d'écran. Critères (1), (2), (3), (4), (8), (9).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import { CriticalityEditor } from '../../src/renderer/features/studio/CriticalityEditor';
import { FieldsEditor } from '../../src/renderer/features/studio/FieldsEditor';

const niveau = (extra: Partial<FieldDef> = {}): FieldDef =>
  ({ key: 'niveau', label: 'Niveau d’importance', type: 'enum', options: [{ key: 'n1', label: 'Standard' }, { key: 'n2', label: 'Élevée' }, { key: 'n3', label: 'Critique' }], ...extra }) as FieldDef;
const CHAMPS: FieldDef[] = [
  { key: 'resume', label: 'Résumé', type: 'text' } as FieldDef,
  niveau(),
  { key: 'zones', label: 'Zones', type: 'multienum', options: [{ key: 'z1', label: 'Nord' }] } as FieldDef,
];
/**
 * ERG-01 (audit du 21/12/2026) : chaque champ est replié sur une ligne ; ses réglages (dont la case et le bloc de criticité) ne sont
 * rendus que déplié. `open` : rang du champ déplié (comme le fait l'éditeur, par `reveal`) ; absent : tous repliés.
 */
const fields = (criticality?: { fieldKey: string | null; onChange: (k: string | null) => void }, champs: FieldDef[] = CHAMPS, open?: number) =>
  renderToStaticMarkup(
    createElement(FieldsEditor, {
      fields: champs,
      idBase: ['projectFields'],
      types: [],
      scopeLabel: 'fiche projet',
      onChange: () => undefined,
      ...(criticality ? { criticality } : {}),
      ...(open !== undefined ? { reveal: { index: open, n: 1 } } : {}),
    }),
  );
/** Chaque champ déplié tour à tour : le rendu de chacun. */
const chaqueChampOuvert = (criticality?: { fieldKey: string | null; onChange: (k: string | null) => void }, champs: FieldDef[] = CHAMPS) => champs.map((_, i) => fields(criticality, champs, i));
const CASE = />Criticité du projet<\/label>/g;

describe('SM-15 (1) : sans criticité, aucun écran de criticité', () => {
  it('sans la prop (champs d’un type d’élément) : aucun texte de criticité', () => {
    expect(fields()).not.toMatch(/Criticité/);
    for (const html of chaqueChampOuvert()) expect(html).not.toMatch(/Criticité/);
  });
  it('avec la prop, rien de choisi : une case sur la seule liste à choix unique, aucun bloc', () => {
    const cases = chaqueChampOuvert({ fieldKey: null, onChange: vi.fn() }).map((html) => {
      expect(html).not.toMatch(/du plus bas au plus haut/);
      expect(html).not.toMatch(/Ne plus utiliser/);
      return (html.match(CASE) ?? []).length;
    });
    // Texte, liste à choix unique, liste à choix multiples : la case n'est que sur la deuxième.
    expect(cases).toEqual([0, 1, 0]);
    expect(fields({ fieldKey: null, onChange: vi.fn() })).not.toMatch(/criticité du projet/i);
  });
  it('aucune liste à choix unique : aucune case', () => {
    for (const html of chaqueChampOuvert({ fieldKey: null, onChange: vi.fn() }, [CHAMPS[0]!, CHAMPS[2]!])) expect(html).not.toMatch(/Criticité/);
  });
});

describe('SM-15 : la question désignée montre ses niveaux, du plus bas au plus haut', () => {
  it('case cochée sur la bonne carte seulement, bloc montré', () => {
    // Replié : la ligne de la question désignée le dit, et elle seule.
    const replie = fields({ fieldKey: 'niveau', onChange: vi.fn() });
    expect(replie.match(/· criticité du projet/g)).toHaveLength(1);
    const autres = [0, 2].map((i) => fields({ fieldKey: 'niveau', onChange: vi.fn() }, CHAMPS, i));
    for (const html of autres) {
      expect(html).not.toMatch(CASE);
      expect(html).not.toMatch(/du plus bas au plus haut/);
    }
    const html = fields({ fieldKey: 'niveau', onChange: vi.fn() }, CHAMPS, 1);
    expect(html.match(CASE)).toHaveLength(1);
    expect(html.match(/type="checkbox"[^>]*checked=""[^>]*\/>Criticité du projet/g) ?? html.match(/checked=""[^>]*\/>Criticité du projet/g)).not.toBeNull();
    expect(html).toMatch(/du plus bas au plus haut/);
  });
  it('désignation sur une question qui n’existe plus : aucun bloc (rien à montrer)', () => {
    for (const html of chaqueChampOuvert({ fieldKey: 'absente', onChange: vi.fn() })) expect(html).not.toMatch(/du plus bas au plus haut/);
  });
});

describe('SM-15 : le bloc', () => {
  const rendu = (field: FieldDef) => renderToStaticMarkup(createElement(CriticalityEditor, { field, onStop: () => undefined }));
  it('niveaux dans l’ordre de la liste, libellés seulement, jamais un nom court', () => {
    const html = rendu(niveau());
    const ordre = ['Standard', 'Élevée', 'Critique'].map((l) => html.indexOf(`>${l}<`));
    expect(ordre.every((i) => i >= 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
    // Texte visible seulement (les valeurs des options de la liste sont des attributs, jamais lus par une personne).
    const visible = html.replace(/<[^>]+>/g, ' ');
    for (const cle of ['n1', 'n2', 'n3']) expect(visible, cle).not.toContain(cle);
    expect(html).not.toMatch(/projectCriticality/);
  });
  it('(3) « au moins » en clair, avec les libellés de la méthode', () => {
    expect(rendu(niveau())).toContain('au moins Élevée : Élevée, Critique');
  });
  it('(2) un libellé renommé se lit tel quel dans le bloc', () => {
    const html = rendu(niveau({ options: [{ key: 'n1', label: 'Courant' }, { key: 'n2', label: 'Sensible' }, { key: 'n3', label: 'Vital' }] }));
    expect(html).toContain('au moins Sensible : Sensible, Vital');
    expect(html).not.toContain('Standard');
  });
  it('(8) champ calculé par une formule : dit', () => {
    expect(rendu(niveau({ formula: { field: 'autre' } }))).toContain('Ce niveau est calculé par une formule');
    expect(rendu(niveau())).not.toContain('calculé par une formule');
  });
  it('dit ce qui retire la criticité, et offre « Ne plus utiliser… » comme bouton', () => {
    const html = rendu(niveau());
    expect(html).toContain('Si vous ôtez cette question ou changez son type, la méthode n’a plus de criticité.');
    expect(html).toMatch(/<button[^>]*>Ne plus utiliser cette question comme criticité<\/button>/);
  });
  it('aucun choix dans la liste : une phrase, pas de lecture « au moins »', () => {
    const html = rendu(niveau({ options: [] }));
    expect(html).toContain('Cette question n’a pas encore de choix');
    expect(html).not.toContain('au moins');
  });
  it('(9) tout au clavier : éléments natifs seulement, aucun focus retiré', () => {
    const html = rendu(niveau());
    expect(html).not.toMatch(/tabindex="-1"/);
    expect(html).not.toMatch(/role="button"/);
    expect(html).toMatch(/<select/);
  });
});
