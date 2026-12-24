/** Ce que les écrans disent d'un projet partagé (D-548). */
import { describe, expect, it } from 'vitest';
import type { TeamActiveView, TeamMemberView } from '../../src/core/contracts/api/team';
import { copyNote, orphanNote } from '../../src/renderer/features/team/project-texts';

const membre = (name: string, admin: boolean, ordinateurs: number): TeamMemberView =>
  ({ id: name, name, admin, me: false, devices: Array.from({ length: ordinateurs }, (_, i) => ({ id: `${name}${i}` })) }) as unknown as TeamMemberView;
const equipe = (...members: TeamMemberView[]) => ({ members, conflicts: [] }) as unknown as TeamActiveView;

describe('un projet partagé, à l’écran', () => {
  it('une copie qui s’échange n’a rien à dire ; les autres le disent', () => {
    expect(copyNote({ here: true })).toBeNull();
    expect(copyNote({ here: false })).toBe('Pas encore reçu sur cet ordinateur.');
    expect(copyNote({ here: true, notice: 'copy' })).toContain('Rien ne s’échange avec elle.');
    expect(copyNote({ here: false, notice: 'trashed' })).toBe('À la corbeille.');
    expect(copyNote({ here: false, notice: 'closed' })).toBe('Il ne vous est pas ouvert.');
    expect(copyNote({ here: true, notice: 'closed' })).toContain('garde ce qu’il a reçu');
  });

  it('sans responsable : qui peut en nomme un, les autres savent à qui le demander', () => {
    const team = equipe(membre('Ana', true, 1), membre('Bo', true, 0), membre('Cléo', false, 1));
    expect(orphanNote(team, true)).toBe('Ce projet n’a plus de responsable. Nommez-en un, vous par exemple.');
    // Bo est administrateur, mais n'a plus d'ordinateur dans l'équipe : il ne répondrait pas.
    expect(orphanNote(team, false)).toBe('Ce projet n’a plus de responsable. Demandez à un administrateur d’en nommer un : Ana.');
  });
});
