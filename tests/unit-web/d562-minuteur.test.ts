/** D-562 — ce qu'un minuteur en cours propose et dit : jamais une durée que la fenêtre refuserait. */
import { describe, expect, it } from 'vitest';
import { readMinutes } from '../../src/core/domain/quick-add';
import { timerStart } from '../../src/renderer/features/projects/time/timer-words';

describe('durée proposée à l’arrêt du minuteur', () => {
  it('jusqu’à 24 h, la durée est préremplie et se relit ; au-delà, elle se demande', () => {
    for (const minutes of [1, 59, 60, 72, 599, 600, 1440]) expect(readMinutes(timerStart(minutes, 'h').text), String(minutes)).toBe(minutes);
    expect(timerStart(72, 'j').advice).toBeNull();
    expect(timerStart(600, 'h').advice).toContain('L’avez-vous oublié ?');
    expect(timerStart(1441, 'h')).toEqual({ text: '', advice: 'Le minuteur tourne depuis 24 h 01. Écrivez le temps vraiment passé, 24 heures au plus.' });
    expect(timerStart(1441, null).text).toBe('');
  });
  it('un projet qui ne compte ni en heures ni en jours : le nombre se demande', () => {
    expect(timerStart(72, 'points')).toEqual({ text: '', advice: 'Le minuteur tourne depuis 1 h 12. Ce projet compte en « points » : écrivez le nombre à ajouter.' });
  });
});
