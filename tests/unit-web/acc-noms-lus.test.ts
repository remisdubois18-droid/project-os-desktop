/**
 * D-336 (WCAG 2.5.3, RGAA 11.9) : le nom lu du bouton « Rappels » commence par le mot affiché ; la suite vient d'un texte
 * réservé aux lecteurs d'écran (`ReminderCenter.tsx`, `readNameRest`). Le nom complet reste celui de `boardBadgeName`.
 */
import { describe, expect, it } from 'vitest';
import { readNameRest } from '../../src/renderer/features/reminders/ReminderCenter';
import { boardBadgeName } from '../../src/renderer/features/reminders/board-cards-model';
import { withActivityName } from '../../src/renderer/features/reminders/activity-model';

describe('nom lu du bouton « Rappels »', () => {
  it.each([
    [0, 0, 0],
    [3, 0, 0],
    [3, 2, 0],
    [1, 1, 4],
  ])('total %i, cartes %i, pour vous %i : « Rappels » + suite = nom complet', (total, cartes, pourVous) => {
    const nom = withActivityName(boardBadgeName(total, cartes), pourVous);
    expect(nom.startsWith('Rappels')).toBe(true);
    expect(`Rappels${readNameRest(nom)}`).toBe(nom);
  });
  it('un nom qui ne commencerait pas par le mot visible est lu en entier après lui', () => {
    expect(readNameRest('Aucun rappel')).toBe(' : Aucun rappel');
  });
});
