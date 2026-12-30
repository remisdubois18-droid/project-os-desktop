/** D-1297 — menu du clic droit dans un texte : ce qu'il propose selon l'endroit cliqué (UC-16). */
import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ Menu: {} }));
import { MAX_SUGGESTIONS, NO_SUGGESTION, textMenu, type TextSpot } from '../../src/main/text-menu';

const spot = (over: Partial<TextSpot> = {}): TextSpot => ({
  isEditable: true,
  selectionText: '',
  misspelledWord: '',
  dictionarySuggestions: [],
  editFlags: { canCut: false, canCopy: false, canPaste: true, canSelectAll: true },
  ...over,
});
const labels = (s: TextSpot) => textMenu(s, () => undefined).map((e) => (e.type === 'separator' ? '—' : e.label));

describe('clic droit dans un texte', () => {
  it('dans un champ : Couper, Copier, Coller, Tout sélectionner ; éteints quand ils ne servent à rien', () => {
    expect(labels(spot())).toEqual(['Couper', 'Copier', 'Coller', '—', 'Tout sélectionner']);
    const shown = textMenu(spot(), () => undefined);
    expect(shown.map((e) => e.enabled ?? null)).toEqual([false, false, true, null, true]);
    expect(shown.map((e) => e.role ?? null)).toEqual(['cut', 'copy', 'paste', null, 'selectAll']);
  });

  it('sur un mot souligné : les propositions d’abord, cinq au plus ; choisir remplace le mot', () => {
    const replace = vi.fn();
    const words = ['anoint', 'réunion', 'Q&R', 'réunions', 'union', 'réunir', 'réunis'];
    const menu = textMenu(spot({ misspelledWord: 'réunoin', dictionarySuggestions: words }), replace);
    // Le mot le plus proche d'abord, même si le dictionnaire anglais a parlé avant.
    expect(menu.slice(0, MAX_SUGGESTIONS).map((e) => e.label)).toEqual(['réunion', 'réunions', 'réunir', 'réunis', 'union']);
    expect(menu[MAX_SUGGESTIONS]!.type).toBe('separator');
    (menu[1]!.click as () => void)();
    expect(replace).toHaveBeenCalledExactlyOnceWith('réunions');
    expect(textMenu(spot({ misspelledWord: 'q&s', dictionarySuggestions: ['Q&R'] }), replace)[0]!.label).toBe('Q&&R');
  });

  it('mot souligné sans proposition : dit, sans rien à choisir', () => {
    const [first] = textMenu(spot({ misspelledWord: 'xqzt' }), () => undefined);
    expect(first).toEqual({ label: NO_SUGGESTION, enabled: false });
  });

  it('hors d’un champ : Copier sur un texte choisi, sinon aucun menu', () => {
    const read = spot({ isEditable: false, selectionText: 'Compte rendu', editFlags: { canCut: false, canCopy: true, canPaste: false, canSelectAll: true } });
    expect(labels(read)).toEqual(['Copier']);
    expect(labels({ ...read, selectionText: ' ' })).toEqual([]);
  });
});
