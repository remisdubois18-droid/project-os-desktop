/** D-1074 : chercher dans le texte d'une réunion et recopier un passage dans ses notes. */
import { describe, expect, it } from 'vitest';
import { foundPassages, quoteOf } from '../../src/renderer/features/meetings/SpokenText';
import { routeOfHit } from '../../src/renderer/features/search/use-search';

const S = [
  { startMs: 0, endMs: 900, text: 'Bonjour à tous', speaker: 'Camille' },
  { startMs: 65_000, endMs: 66_000, text: 'Le déménagement\nest repoussé', speaker: 'Hugo' },
  { startMs: 70_000, endMs: 71_000, text: 'Déménagement noté', speaker: null },
];
const ranks = (q: string, who = '') => foundPassages(S, q, who).map((p) => p.rank);

describe('D-1074', () => {
  it('tous les mots, sans accents, et la personne', () => {
    expect(ranks('')).toEqual([0, 1, 2]);
    expect(ranks('demenagement')).toEqual([1, 2]);
    expect(ranks('demenagement repousse')).toEqual([1]);
    expect(ranks('', 'Hugo')).toEqual([1]);
    expect(ranks('bonjour', 'Hugo')).toEqual([]);
  });
  it('un passage recopié tient sur une ligne et dit qui parle et quand', () => {
    expect(quoteOf(S[1]!, true)).toBe('Hugo (1:05) : Le déménagement est repoussé');
    expect(quoteOf(S[2]!, true)).toBe('À 1:10 : Déménagement noté');
    expect(quoteOf(S[2]!, false)).toBe('Déménagement noté');
  });
  it('un résultat « Dit en réunion » ouvre la réunion', () => {
    expect(routeOfHit({ kind: 'spoken', id: 't', projectId: 'p', itemId: 'm' })).toEqual({ route: { kind: 'project', projectId: 'p', tab: 'tab:meetings' }, meetingId: 'm' });
  });
});
