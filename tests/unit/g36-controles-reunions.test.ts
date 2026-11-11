/**
 * Contrôles promis par D-198 (revue g35, SM-20 constats 1 à 3) : à l'import et à la publication, une réunion attendue est
 * vérifiée comme un document attendu. Fonctions pures, aucun écran.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition, validateMethodDraft } from '../../src/core/domain/method-validation';
import { phasesMethod } from '../../src/core/methods/builtin';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function atelier(): Souple {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.g36_controles';
  d.formatVersion = 2;
  d.phases[0].exit = { ...d.phases[0].exit, id: 'sortie_cadrage' };
  d.phases[0].points = [
    { id: 'pt_a', label: 'Point A', level: 'required', checks: [] },
    { id: 'pt_info', label: 'Point pour information', level: 'info', checks: [] },
  ];
  d.modules = { meetings: { meetingTypes: [{ key: 'copil', label: 'Comité de pilotage', sections: [{ key: 'faits', kind: 'facts', title: 'Faits' }] }] } };
  if (!d.objectTypes.some((t: Souple) => t.traits.includes('meeting'))) throw new Error('la méthode d’essai doit porter une sorte « réunion »');
  d.expectedMeetings = [{ id: 'reu_a', label: 'Comité de lancement', phase: d.phases[0].key, obligation: 'required', point: 'pt_a', meetingType: 'copil' }];
  return d;
}
const messages = (d: Souple): string[] => validateMethodDefinition(d as MethodDefinition).issues.map((i) => i.message);

describe('g36 — réunions attendues contrôlées à l’import et à la publication (D-198)', () => {
  it('la méthode d’essai est valide', () => {
    expect(messages(atelier())).toEqual([]);
    expect(validateMethodDraft(atelier() as MethodDefinition).issues).toEqual([]);
  });
  it('réunion obligatoire demandée par un point « pour information » : refusée ; facultative : permise', () => {
    const d = atelier();
    d.expectedMeetings[0].point = 'pt_info';
    expect(messages(d).join('\n')).toMatch(/Comité de lancement.*pour information/);
    d.expectedMeetings[0].obligation = 'optional';
    expect(messages(d)).toEqual([]);
  });
  it('type de réunion cité absent du bloc des réunions : refusé', () => {
    const d = atelier();
    d.expectedMeetings[0].meetingType = 'inexistant';
    expect(messages(d).join('\n')).toMatch(/Comité de lancement.*type de réunion/);
  });
  it('réunion obligatoire sans aucune sorte « réunion » : refusée ; facultative : permise', () => {
    const d = atelier();
    d.objectTypes = d.objectTypes.map((t: Souple) => ({ ...t, traits: t.traits.filter((x: string) => x !== 'meeting') }));
    expect(messages(d).join('\n')).toMatch(/Comité de lancement.*sorte/);
    d.expectedMeetings[0].obligation = 'optional';
    expect(messages(d).join('\n')).not.toMatch(/Comité de lancement/);
  });
});
