/**
 * F3B — textes : aucun mot interdit (D-59, choix 10) ; `plural` du noyau jamais recopié dans les fichiers neufs.
 * Écrit dans la même passe que les textes.
 */
import { describe, expect, it } from 'vitest';
import { lentFallbackText, lentWindowText } from '../../src/core/domain/relay-text';

const FORBIDDEN = /verrou|bloqu|\bgel\b|relais|paquet|empreinte|accord|synchronis/i;

describe('F3B — textes de la confirmation', () => {
  it('aucun mot interdit dans les phrases de la fenêtre ni du refus de repli', () => {
    for (const relayKind of ['lend', 'transfer'] as const) {
      for (const overdueDays of [0, 3]) {
        const v = { relayKind, counterpartName: 'Marie', since: '2026-10-30', until: relayKind === 'lend' ? '2026-11-14' : null, overdueDays };
        const w = lentWindowText(v);
        for (const text of [w.title, w.body, lentFallbackText(v)]) expect(text).not.toMatch(FORBIDDEN);
      }
    }
  });
});
