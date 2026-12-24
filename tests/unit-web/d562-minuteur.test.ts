/** D-562 — ce qu'un minuteur en cours propose et dit : jamais une durée que la fenêtre refuserait. */
import { describe, expect, it } from 'vitest';
import { readMinutes } from '../../src/core/domain/quick-add';
import type { RunningTimer } from '../../src/core/contracts/api/myday';
import { blockedStopText, timerBefore, timerStart } from '../../src/renderer/features/projects/time/timer-words';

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

describe('ce qu’une question dit du minuteur avant le geste', () => {
  const at = '2026-12-24T08:00:00.000Z';
  const now = Date.parse(at) + 72 * 60_000;
  const timer: RunningTimer = { itemId: 'i1', projectId: 'p1', projectName: 'Alpha', ref: 'K-1', title: 'Migration', startedAt: at, blocked: null };

  it('l’élément ou le projet atteint : le temps écoulé, et ce que le geste empêchera', () => {
    const text = 'Le minuteur tourne sur K-1 « Migration » depuis 1 h 12. Une fois l’élément supprimé, ce temps ne pourra plus être enregistré.';
    expect(timerBefore(timer, { itemIds: ['i0', 'i1'] }, now, 'l’élément supprimé')).toBe(text);
    expect(timerBefore(timer, { projectId: 'p1' }, now, 'le projet clôturé')).toContain('Une fois le projet clôturé');
  });
  it('rien à dire : aucun minuteur, un autre élément, un autre projet, ou un temps déjà impossible à enregistrer', () => {
    expect(timerBefore(null, { projectId: 'p1' }, now, 'x')).toBeNull();
    expect(timerBefore(timer, { itemIds: [] }, now, 'x')).toBeNull();
    expect(timerBefore(timer, { projectId: 'p2' }, now, 'x')).toBeNull();
    expect(timerBefore({ ...timer, blocked: 'item-trashed' }, { projectId: 'p1' }, now, 'le projet clôturé')).toBeNull();
  });
  it('effacer pour de bon perd le temps : c’est dit, avec le moyen de le garder', () => {
    const trashed: RunningTimer = { ...timer, blocked: 'item-trashed' };
    expect(timerBefore(trashed, { itemIds: ['i1'] }, now)).toBe('Le minuteur tourne sur K-1 « Migration » depuis 1 h 12. Ce temps sera perdu. Cet élément est dans la corbeille. Pour garder ce temps, restaurez-le d’abord.');
    expect(blockedStopText(trashed, 'item-trashed', now)).toContain('depuis 1 h 12.\n\nCet élément est dans la corbeille.');
  });
});
