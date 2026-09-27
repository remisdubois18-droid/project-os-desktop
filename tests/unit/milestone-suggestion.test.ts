/**
 * Date de jalon suggérée par la méthode (décision R-11, écart EC-38) : règle pure du noyau. Début d'une phase = son
 * entrée, sinon la création du projet (première phase), sinon la fin de la phase précédente (passage, date prévue,
 * ou date suggérée) ; phase passée ou sans durée indicative : aucune suggestion.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { suggestMilestoneDates, type PhaseTiming } from '../../src/core/domain/phases';

function method(durations: (number | undefined)[]): MethodDefinition {
  return {
    phases: durations.map((d, i) => ({ key: `p${i + 1}`, label: `Phase ${i + 1}`, ...(d ? { suggestedDurationDays: d } : {}) })),
  } as unknown as MethodDefinition;
}

const timing = (key: string, over: Partial<PhaseTiming> = {}): PhaseTiming => ({ key, status: 'pending', enteredAt: null, exitedAt: null, plannedEnd: null, ...over });

describe('dates suggérées des jalons (R-11, EC-38)', () => {
  it('première phase non commencée : depuis la création du projet ; chaîne par les dates suggérées', () => {
    const s = suggestMilestoneDates(method([10, 5, 1]), [timing('p1'), timing('p2'), timing('p3')], '2026-10-01');
    expect([...s.values()].map((x) => x.suggestedEnd)).toEqual(['2026-10-11', '2026-10-16', '2026-10-17']);
    expect(s.get('p1')!.suggestionBasis).toBe('10 jours après la création du projet (01/10/2026)');
    expect(s.get('p3')!.suggestionBasis).toBe('1 jour après la date suggérée du jalon précédent (16/10/2026)');
  });

  it('phase passée : pas de suggestion ; la suivante part de son entrée, sinon du passage du jalon', () => {
    const phases = [
      timing('p1', { status: 'passed', enteredAt: '2026-10-01', exitedAt: '2026-10-20', plannedEnd: '2026-10-15' }),
      timing('p2', { status: 'active' }),
    ];
    const s = suggestMilestoneDates(method([10, 30]), phases, '2026-10-01');
    expect(s.get('p1')).toEqual({ suggestedEnd: null, suggestionBasis: null });
    expect(s.get('p2')).toEqual({ suggestedEnd: '2026-11-19', suggestionBasis: '30 jours après le passage du jalon précédent (20/10/2026)' });
    phases[1] = timing('p2', { status: 'active', enteredAt: '2026-10-22' });
    expect(suggestMilestoneDates(method([10, 30]), phases, '2026-10-01').get('p2')!.suggestedEnd).toBe('2026-11-21');
  });

  it('phase sans durée indicative : pas de suggestion ; la chaîne continue par sa date prévue, sinon s’interrompt', () => {
    const planned = suggestMilestoneDates(method([undefined, 7]), [timing('p1', { plannedEnd: '2026-12-01' }), timing('p2')], '2026-10-01');
    expect(planned.get('p1')!.suggestedEnd).toBeNull();
    expect(planned.get('p2')).toEqual({ suggestedEnd: '2026-12-08', suggestionBasis: '7 jours après la date prévue du jalon précédent (01/12/2026)' });
    const broken = suggestMilestoneDates(method([undefined, 7]), [timing('p1'), timing('p2')], '2026-10-01');
    expect(broken.get('p2')!.suggestedEnd).toBeNull();
    // Méthode sans aucune durée : aucune suggestion.
    expect([...suggestMilestoneDates(method([undefined, undefined]), [timing('p1'), timing('p2')], '2026-10-01').values()].every((x) => x.suggestedEnd === null)).toBe(true);
  });

  it('la date prévue n’est jamais modifiée par le calcul', () => {
    const phases = [timing('p1', { status: 'active', enteredAt: '2026-10-01', plannedEnd: '2027-01-01' })];
    const s = suggestMilestoneDates(method([10]), phases, '2026-10-01');
    expect(s.get('p1')!.suggestedEnd).toBe('2026-10-11');
    expect(phases[0]!.plannedEnd).toBe('2027-01-01');
  });
});
