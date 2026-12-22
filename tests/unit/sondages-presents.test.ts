/**
 * SONDAGES-REUNIONS, étape 3 — aide pure « présents et réponses » d'un sondage **nominatif** : qui, parmi les participants
 * présents d'une réunion, a déjà une réponse. Rapprochement par la règle unique des noms (`sameName`).
 */
import { describe, expect, it } from 'vitest';
import { presentRespondents } from '../../src/core/surveys';

const P = (name: string, attendance: 'unknown' | 'present' | 'excused' | 'absent') => ({ name, attendance });
const R = (respondentName: string) => ({ respondentName });

describe('SONDAGES-REUNIONS — présents proposés comme répondants', () => {
  it('seuls les présents sont proposés, dans l’ordre des participants', () => {
    const out = presentRespondents([P('Ana', 'present'), P('Bo', 'excused'), P('Cy', 'absent'), P('Dee', 'unknown'), P('Eli', 'present')], []);
    expect(out).toEqual([
      { name: 'Ana', answered: false },
      { name: 'Eli', answered: false },
    ]);
  });

  it('règle unique des noms (espaces de bord seulement, casse gardée)', () => {
    const out = presentRespondents([P('  Ana ', 'present'), P('Bo', 'present'), P('cy', 'present'), P('Dee', 'present')], [R('Ana'), R('Bo'), R('Cy'), R('Autre')]);
    expect(out.map((p) => [p.name, p.answered])).toEqual([
      ['  Ana ', true],
      ['Bo', true],
      ['cy', false],
      ['Dee', false],
    ]);
  });

  it('un nom vide ne rapproche rien', () => {
    expect(presentRespondents([P('', 'present')], [R('')])).toEqual([{ name: '', answered: false }]);
  });
});
