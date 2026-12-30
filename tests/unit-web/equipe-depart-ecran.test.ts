/** Quels projets un départ laisserait sans responsable, ou sans personne pour les lire (D-548). */
import { describe, expect, it } from 'vitest';
import type { TeamActiveView, TeamMemberView, TeamSharedProjectView } from '../../src/core/contracts/api/team';
import { heldNote, notYetReceived, successorsOf, toHandOver } from '../../src/renderer/features/team/leave-texts';

const membre = (name: string, plus: Partial<TeamMemberView> = {}): TeamMemberView => ({ id: name, name, personId: null, admin: false, founder: false, senior: false, me: false, suppliers: false, projectCount: 0, devices: [{ id: `poste ${name}`, label: '', here: false, addedAt: '', lastSeenAt: null }], sheet: null, ...plus });
const projet = (name: string, ownerIds: string[], holderIds: string[], plus: Partial<TeamSharedProjectView> = {}): TeamSharedProjectView => ({ id: name, name, here: true, ownerNames: ownerIds, ownerIds, holderIds, canManage: true, canNameOwners: true, access: [], memberCount: 2, ...plus });
const equipe = (projects: TeamSharedProjectView[]) => ({ members: [membre('Ana', { admin: true }), membre('Bo'), membre('Cléo', { devices: [] }), membre('Dan', { devices: [] })], conflicts: [{ memberId: 'Dan', memberName: 'Dan', devices: [] }], projects }) as unknown as TeamActiveView;

describe('avant un départ', () => {
  const projects = [projet('Seul', ['Bo'], ['Bo']), projet('À deux', ['Ana', 'Bo'], ['Ana', 'Bo']), projet('Nommée, rien reçu', ['Ana', 'Bo'], ['Bo']), projet('Orphelin', [], ['Bo'])];
  it('distingue qui reprend de ce qui n’est pas encore arrivé', () => {
    expect(toHandOver(projects, 'Bo').map((p) => p.name)).toEqual(['Seul']);
    expect(notYetReceived(projects, 'Bo').map((p) => p.name)).toEqual(['Nommée, rien reçu']);
    expect([...toHandOver(projects, 'Ana'), ...notYetReceived(projects, 'Ana')]).toEqual([]);
  });
  it('ne propose ni la personne qui part, ni celle qui n’a plus d’ordinateur ; un conflit à trancher ne compte pas comme un départ', () => {
    expect(successorsOf(equipe([]), membre('Bo')).map((m) => m.name)).toEqual(['Ana', 'Dan']);
  });
});

it('des changements retenus : seulement un projet reçu ici, sans responsable et sans clé en service', () => {
  expect(heldNote(equipe([projet('Libre', [], ['Bo']), projet('Pas ici', [], ['Ana'], { held: true, here: false }), projet('Va repartir', ['Ana'], ['Ana'], { held: true })]))).toBeNull();
  expect(heldNote(equipe([projet('Site public', [], ['Bo'], { held: true })]))).toContain('« Site public »');
});
