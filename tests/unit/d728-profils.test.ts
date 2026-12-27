/** D-729 (UC-18) : compétences en mots libres, rapprochées sans casse ni accents. */
import { describe, expect, it } from 'vitest';
import { matchSkills, settleSkills, skillKey, skillsIn } from '../../src/core/people/profiles';

describe('compétences', () => {
  it('casse, accents et espaces ne comptent pas ; la ponctuation, si', () => {
    expect(skillKey('  Réseau   LOCAL ')).toBe('reseau local');
    expect(new Set(['C', 'C++', 'C#'].map(skillKey)).size).toBe(3);
  });

  it('une saisie séparée par des virgules ou des points-virgules', () => {
    expect(skillsIn(' Java, base de données ;; , C++ ')).toEqual(['Java', 'base de données', 'C++']);
    expect(skillsIn('  ')).toEqual([]);
  });

  it('chacune une fois, écrite comme elle l’est déjà ailleurs, triée', () => {
    expect(settleSkills(['sql', 'JAVA', 'java', ' ', 'Écriture'], ['Java', 'java'])).toEqual(['Écriture', 'Java', 'sql']);
  });

  it('demandées et tenues, dans l’ordre demandé', () => {
    expect(matchSkills(['SQL', 'Java', 'Réseau'], ['reseau', 'sql'])).toEqual({ has: ['SQL', 'Réseau'], lacks: ['Java'] });
    expect(matchSkills([], ['SQL'])).toEqual({ has: [], lacks: [] });
  });
});
