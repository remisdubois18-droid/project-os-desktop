/**
 * D2B, étape 1 : cohérence des bornes avec celles d'ailleurs (peut importer le backend, contrairement au fichier du
 * noyau). Les bornes d'une pièce sont ajoutées à l'étape 4.
 */
import { describe, expect, it } from 'vitest';
import { commentParams } from '../../src/core/contracts/api/comments';
import { COMMENT_MAX_PER_ITEM, COMMENT_TEXT_MAX } from '../../src/core/domain/card-notes';
import { CHECKLIST_MAX_ENTRIES } from '../../src/core/contracts/api/checklists';

describe('D2B : cohérence des bornes des commentaires', () => {
  it('le contrat accepte toute chaîne que le noyau peut juger (la phrase de refus vient du noyau, pas d’un message technique)', () => {
    const big = 'a'.repeat(COMMENT_TEXT_MAX + 1);
    expect(commentParams['comment.add'].safeParse({ itemId: 'x', text: big }).success).toBe(true);
    expect(commentParams['comment.edit'].safeParse({ id: 'x', text: big }).success).toBe(true);
  });
  it('un fil reste une borne d’ordre de grandeur voisin de celle des cases (même esprit : borne contre une entrée fabriquée)', () => {
    expect(COMMENT_MAX_PER_ITEM).toBeGreaterThanOrEqual(CHECKLIST_MAX_ENTRIES);
    expect(COMMENT_MAX_PER_ITEM * COMMENT_TEXT_MAX * 4).toBeLessThan(16 * 1024 * 1024);
  });
});
