/** V2-6 (D-7 d’AUD-8) : le filtre « Type d’élément » du Journal ne montre jamais un code brut pour un genre que le serveur écrit. */
import { describe, expect, it } from 'vitest';
import { KIND_LABELS } from '../../src/core/journal/kind-labels';
import { elementTypeLabel } from '../../src/renderer/features/history/JournalPage';

describe('V2-6 — Journal : genres « checklist » et « mail_account »', () => {
  it('chacun a son libellé en français dans le filtre', () => {
    expect(elementTypeLabel({ value: 'checklist', label: 'checklist' })).toBe('Liste à cocher');
    expect(elementTypeLabel({ value: 'mail_account', label: 'mail_account' })).toBe('Compte de messagerie');
    expect(KIND_LABELS['checklist']).toBe('Liste à cocher');
    expect(KIND_LABELS['mail_account']).toBe('Compte de messagerie');
  });
});
