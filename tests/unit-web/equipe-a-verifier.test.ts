/** D-537 : textes et rangement de « À vérifier ». Les écrans sont joués par `tests/e2e/equipe-a-verifier.spec.ts`. */
import { describe, expect, it } from 'vitest';
import type { TeamReviewEntry } from '../../src/core/contracts/api/team-review';
import { bannerText, dropQuestion, onlyToRead, reviewCards, reviewGroups, reviewTabLabel, saidBy, valueText } from '../../src/renderer/features/team/review/review-texts';

const NOW = Date.parse('2026-12-24T10:00:00.000Z');
const entree = (plus: Partial<TeamReviewEntry>): TeamReviewEntry => ({ id: 'a', mark: 'm', kind: 'value', projectId: null, projectName: null, itemId: null, subject: 'A-1', field: null, message: '', shown: null, others: [], lines: [], more: false, at: '', mine: true, actions: ['shown', 'other'], ...plus });

describe('« À vérifier »', () => {
  it('l’onglet compte tout, le bandeau seulement ce qui concerne la personne', () => {
    expect(reviewTabLabel(undefined)).toBe('À vérifier');
    expect(reviewTabLabel({ entries: [], total: 0, mine: 0 })).toBe('À vérifier');
    expect(reviewTabLabel({ entries: [], total: 3, mine: 1 })).toBe('À vérifier (3)');
    expect(bannerText(0)).toBeNull();
    expect(bannerText(1)).toBe('1 saisie de l’équipe est à vérifier. ');
    expect(bannerText(2)).toBe('2 saisies de l’équipe sont à vérifier. ');
  });

  it('ce qui attend une autre personne se montre à part et ne se compte pas dans l’onglet', () => {
    const bloquee = entree({ id: 'x', actions: [] });
    expect(reviewTabLabel({ entries: [entree({}), bloquee], total: 2, mine: 1 })).toBe('À vérifier (1)');
    expect(reviewTabLabel({ entries: [bloquee], total: 1, mine: 0 })).toBe('À vérifier');
    expect(reviewGroups([bloquee, entree({})]).map((g) => [g.title, g.entries.map((e) => e.id)])).toEqual([['Vos saisies', ['a']], ['1 choix attend une autre personne', ['x']]]);
  });

  it('les avis à lire sont ensemble, après ce qui demande un geste', () => {
    const avis = entree({ id: 'avis', kind: 'moved', actions: ['seen'] });
    expect(reviewGroups([avis, entree({})]).map((g) => [g.key, g.entries.map((e) => e.id)])).toEqual([['mine', ['a']], ['info', ['avis']]]);
  });

  it('une carte par fiche : ses champs en désaccord s’y suivent ; le reste garde sa carte', () => {
    const champ = (id: string, itemId: string | null) => entree({ id, itemId });
    expect(reviewCards([champ('1', 'f'), champ('2', 'g'), champ('3', 'f'), champ('4', null), champ('5', null), entree({ id: '6', itemId: 'f', kind: 'refused' })]).map((c) => c.map((e) => e.id))).toEqual([['1', '3'], ['2'], ['4'], ['5'], ['6']]);
  });

  it('ranger une saisie non retenue la perd : une question le dit ; un simple avis se range sans question', () => {
    expect(dropQuestion(entree({ kind: 'refused' }))?.title).toBe('Écarter cette saisie ?');
    expect(dropQuestion(entree({ kind: 'late' }))?.title).toBe('Écarter ces temps ?');
    expect(dropQuestion(entree({ kind: 'moved' }))).toBeNull();
  });

  it('qui a saisi, quand, et une valeur vide se disent en mots', () => {
    const v = { key: 'k', text: '', memberName: 'Nadia Leroy', mine: false, at: '2026-12-24T09:58:00.000Z' };
    expect(valueText('')).toBe('Aucune valeur');
    expect(saidBy(v, NOW)).toBe('Nadia Leroy, il y a 2 minutes');
    expect(saidBy({ ...v, mine: true }, NOW)).toBe('Vous, il y a 2 minutes');
    expect(saidBy({ ...v, memberName: null, at: '' }, NOW)).toBe('Une personne de l’équipe');
  });

  it('un clic ne range que des avis : jamais un choix à faire ni une saisie refusée', () => {
    const avis = entree({ id: 'avis', kind: 'moved', actions: ['seen'] });
    expect(onlyToRead([avis, entree({}), entree({ kind: 'refused', actions: ['seen'] }), entree({ kind: 'removed', actions: ['seen', 'delete'] }), entree({ kind: 'late', mine: false, actions: ['seen'] })])).toEqual([avis]);
  });

  it('vos saisies d’abord, sans groupe vide', () => {
    const [a, b] = [entree({ id: 'a', mine: false }), entree({ id: 'b' })];
    expect(reviewGroups([a, b]).map((g) => [g.title, g.entries.map((e) => e.id)])).toEqual([['Vos saisies', ['b']], ['Entre d’autres personnes', ['a']]]);
    const temps = entree({ id: 't', kind: 'late', mine: false });
    expect(reviewGroups([a, temps]).map((g) => [g.title, g.entries.map((e) => e.id)])).toEqual([['Temps à ajouter ou à écarter', ['t']], ['Entre d’autres personnes', ['a']]]);
    expect(reviewGroups([b])).toHaveLength(1);
    expect(reviewGroups([])).toEqual([]);
  });
});
