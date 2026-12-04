/**
 * FINITIONS-D280 F3, point 2 (EDITEUR-D4) — le filtre du tableau lit la description d'une carte par `renderPlain` (aide du noyau) : un mot coupé par une
 * marque est trouvé, l'adresse d'un lien ne l'est plus ; le titre et la référence sont lus comme avant.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { applyFilter, EMPTY_FILTER, makeFilterEnv } from '../../src/renderer/features/projects/views/kanban-filter';

const typeKey = simpleMethod.objectTypes.find((t) => t.roles?.description === 'description')!.key;
const item = (id: string, title: string, description: string): Item =>
  ({ id, ref: id.toUpperCase(), projectId: 'p', typeKey, title, state: 'a_faire', fields: { description } }) as unknown as Item;
const items = [
  item('a1', 'Carte cherchée', 'Préparer la **ré**union avec ++Jean++ Dupont et le [prestataire](https://fournisseur.example/contrat) demain'),
  item('a2', 'Carte témoin', 'Préparer la réunion avec Jean Dupont demain'),
];
const env = makeFilterEnv({ def: simpleMethod, items, assignments: [], late: new Set(), today: '2026-03-10' });
const hits = (text: string): string[] => applyFilter(items, { ...EMPTY_FILTER, text }, env).map((c) => c.title);

describe('F3 point 2 : filtre du tableau, description sans marques', () => {
  it('la description lue est le texte sans marques ni adresse', () => {
    expect(env.descriptionOf?.(items[0]!)).toBe('Préparer la réunion avec Jean Dupont et le prestataire demain');
  });
  it('un mot coupé par une marque est trouvé ; l’adresse d’un lien ne l’est plus ; le texte du lien l’est', () => {
    expect(hits('réunion')).toEqual(['Carte cherchée', 'Carte témoin']);
    expect(hits('fournisseur')).toEqual([]);
    expect(hits('prestataire')).toEqual(['Carte cherchée']);
    expect(hits('A1')).toEqual(['Carte cherchée']);
  });
});
