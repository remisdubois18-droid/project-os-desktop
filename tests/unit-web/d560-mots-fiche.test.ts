/** Mots de la fiche (LEXIQUE : « carte » reste au Kanban) et section « Dépendances » (D-560) : une tâche déjà reliée est dite, jamais « introuvable ». */
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import { nothingFoundText } from '../../src/renderer/features/projects/tasks/ItemLinksSection';
import { displayedTexts } from './textes-affiches';

const SOURCES = import.meta.glob(['../../src/{core,backend,renderer}/**/*.{ts,tsx}', '!../../src/core/methods/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const textsOf = (file: RegExp) => Object.entries(SOURCES).flatMap(([path, source]) => (file.test(path) ? displayedTexts(source, path).map((t) => t.text) : []));

describe('mots de la fiche', () => {
  it('commentaires, pièces jointes, listes à cocher et étiquettes disent « élément » ; « carte » seulement pour le Kanban et « Créer une carte » depuis une case (LEXIQUE)', () => {
    const texts = textsOf(/(projects\/(card-notes-text|checklist-text|CardComments|CardFiles|CardReuse|Checklist\w+|ItemSheetParts)|core\/domain\/(card-notes|checklist-\w+)|modules\/(comments|cardfiles|checklists)\/service)\.tsx?$/);
    expect(texts.length).toBeGreaterThan(100);
    const board = /tableau|colonne|là où arrive une carte nouvelle|modèle de carte|cases?(?!\w)|créer (une|la) carte|carte créée|(ouvrir|titre de) la carte|a (pas )?été créée/i;
    expect(texts.filter((t) => /(?<!\w)cartes?(?!\w)/i.test(t) && !board.test(t))).toEqual([]);
  });
  it('« cockpit » n’est plus écrit nulle part : c’est le tableau de bord', () => {
    expect(textsOf(/./).filter((t) => /(?<![\w-])cockpit(?![\w-])/i.test(t.replace(/^cockpit(?= cockpit-|$)/, '')))).toEqual([]);
  });
});

describe('« Dépendances » : pourquoi rien n’est proposé', () => {
  const item = (n: number, title: string, more: Partial<Item> = {}) => ({ id: `i${n}`, ref: `A-${n}`, title, typeKey: 'action', state: null, deletedAt: null, ...more }) as Item;
  const link = (fromId: string, toId: string, kind = 'depends_on') => ({ id: `${fromId}${toId}`, fromId, toId, kind }) as Link;
  const me = item(1, 'Préparer la salle');
  const items = [me, item(7, 'Mettre en ligne'), item(8, 'Mettre à jour'), item(9, 'Mettre au propre', { deletedAt: '2026-01-01' })];
  const said = (query: string, links: Link[], relation: 'waits' | 'blocks' | 'related' = 'waits') => nothingFoundText(me, items, links, relation, query);
  it('déjà reliée : la référence, le titre et la sorte de lien, quel que soit le sens cherché', () => {
    expect(said('en ligne', [link('i1', 'i7')])).toBe('Déjà reliée : A-7 Mettre en ligne (Attend).');
    expect(said('a-7', [link('i7', 'i1')])).toBe('Déjà reliée : A-7 Mettre en ligne (Bloque).');
    expect(said('en ligne', [link('i7', 'i1', 'relates')], 'related')).toBe('Déjà reliée : A-7 Mettre en ligne (Reliée à).');
    expect(said('mettre', [link('i1', 'i7'), link('i8', 'i1')])).toBe('Déjà reliées : A-7 Mettre en ligne (Attend), A-8 Mettre à jour (Bloque).');
  });
  it('beaucoup de tâches reliées : trois citées, le reste compté', () => {
    const many = [2, 3, 4, 5, 6].map((n) => item(n, `Écran ${n}`));
    expect(nothingFoundText(me, [me, ...many], many.map((i) => link('i1', i.id)), 'waits', 'écran')).toBe('Déjà reliées : A-2 Écran 2 (Attend), A-3 Écran 3 (Attend), A-4 Écran 4 (Attend) et 2 autres.');
  });
  it('la tâche de la fiche, un lien d’une autre sorte, une tâche supprimée, rien du tout', () => {
    expect(said('préparer', [])).toBe('Un élément ne se relie pas à lui-même.');
    expect(said('au propre', [link('i1', 'i9')])).toBe('Aucune tâche trouvée.');
    expect(said('introuvable', [])).toBe('Aucune tâche trouvée.');
  });
});
