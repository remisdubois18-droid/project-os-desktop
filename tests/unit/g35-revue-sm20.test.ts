/**
 * Revue g35 (SM-20, constat 1, côté éditeur) : une réunion obligatoire ne dépend pas d'un point « pour information », comme un
 * document obligatoire (ARB-I-08, étendu aux réunions par ORCH, D-198). Fonctions pures, aucun écran.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { addMeeting, updateMeeting } from '../../src/core/studio/meeting-editing';
import { setPointLevel } from '../../src/core/studio/milestone-editing';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function atelier(level: 'required' | 'info'): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.g35_revue';
  d.formatVersion = 2;
  d.phases[0].exit = { ...d.phases[0].exit, id: 'sortie_cadrage' };
  d.phases[0].points = [{ id: 'pt_a', label: 'Point A', level, checks: [] }];
  return d as MethodDefinition;
}
const withMeeting = (def: MethodDefinition): { def: MethodDefinition; id: string } => {
  const r = addMeeting(def, def.phases[0]!.key) as { def: MethodDefinition; meetingId: string };
  expect(r).not.toHaveProperty('refused');
  return { def: r.def, id: r.meetingId };
};

describe('g35 — réunion obligatoire et point « pour information »', () => {
  it('rattacher une réunion obligatoire à un point « pour information » est refusé, dans les deux ordres', () => {
    const { def, id } = withMeeting(atelier('info'));
    expect(updateMeeting(def, id, { point: 'pt_a', obligation: 'required' })).toHaveProperty('refused');
    const attached = updateMeeting(def, id, { point: 'pt_a' }) as { def: MethodDefinition };
    expect(attached).not.toHaveProperty('refused');
    expect(updateMeeting(attached.def, id, { obligation: 'required' })).toHaveProperty('refused');
  });
  it('un point demandé par une réunion obligatoire ne peut pas passer « pour information » ; facultative : permis', () => {
    const { def, id } = withMeeting(atelier('required'));
    const req = (updateMeeting(def, id, { point: 'pt_a', obligation: 'required' }) as { def: MethodDefinition }).def;
    const r = setPointLevel(req, req.phases[0]!.key, 'pt_a', 'info') as { refused?: string };
    expect(r.refused).toMatch(/réunion/);
    const opt = (updateMeeting(req, id, { obligation: 'optional' }) as { def: MethodDefinition }).def;
    expect(setPointLevel(opt, opt.phases[0]!.key, 'pt_a', 'info')).not.toHaveProperty('refused');
  });
});
