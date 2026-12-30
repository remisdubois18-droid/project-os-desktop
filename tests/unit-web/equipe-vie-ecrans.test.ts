/** D-540 : ce que les écrans disent de la vie d'équipe. L'application assemblée est jouée par `tests/e2e/equipe-vie.spec.ts`. */
import { describe, expect, it } from 'vitest';
import type { TeamPresentView } from '../../src/core/contracts/api/team-life';
import type { TeamOverview, TeamProjectView } from '../../src/core/contracts/api/team';
import { handedRows } from '../../src/renderer/features/my-work/MyWorkHanded';
import type { MyWorkRow } from '../../src/renderer/features/my-work/data';
import { reachNote } from '../../src/renderer/features/projects/MentionReach';
import type { ActivityLoad } from '../../src/renderer/features/reminders/activity-data';
import { arrivedForYou } from '../../src/renderer/features/reminders/activity-model';
import { byPerson } from '../../src/renderer/features/team/presence-store';
import { presentText, sheetLines, withPresent } from '../../src/renderer/features/team/team-texts';

const present = (name: string, opened: [string, boolean][] = [], plus: Partial<TeamPresentView> = {}): TeamPresentView => ({
  memberId: name, name, me: false, deviceLabel: `Poste ${name}`,
  opened: opened.map(([itemId, editing]) => ({ projectId: 'p1', itemId, kind: 'item', editing, since: '2026-12-24T08:00:00.000Z' })), ...plus,
});

describe('qui est là', () => {
  it('une ligne par personne, celle qui modifie d’abord ; son propre autre ordinateur est dit tel', () => {
    const gens = byPerson([
      present('Nadia', [['a', false]]),
      present('Hugo', [['b', true]]),
      present('Hugo', [['a', true]], { deviceLabel: 'Portable' }),
      present('Camille', [['a', false]], { me: true, deviceLabel: 'Portable' }),
    ]);
    expect(gens.map((g) => [g.name, g.computers.length])).toEqual([['Hugo', 2], ['Nadia', 1], ['Camille', 1]]);
    expect(sheetLines(gens, 'a').map((l) => l.text)).toEqual(['Hugo modifie cette fiche en ce moment.', 'Nadia a aussi ouvert cette fiche.', 'Cette fiche est aussi ouverte sur votre ordinateur « Portable ».']);
    expect(sheetLines(gens, 'c')).toEqual([]);
    // D-1205 : dans une réunion ouverte à plusieurs.
    expect(sheetLines(gens, 'a', 'réunion').map((l) => l.text)).toEqual(['Hugo écrit aussi dans cette réunion.', 'Nadia a aussi ouvert cette réunion.', 'Cette réunion est aussi ouverte sur votre ordinateur « Portable ».']);
  });
  it('où est la personne, sans nommer un projet inconnu ici', () => {
    const [hugo] = byPerson([present('Hugo', [['a', true]])]);
    expect(presentText(hugo!, [{ id: 'p1', name: 'Site public' }])).toBe('là maintenant, dans «\u00a0Site public\u00a0»');
    expect(presentText(hugo!, [])).toBe('là maintenant');
    expect(withPresent([{ name: 'Nadia', here: false }, { name: 'Hugo', here: true }])).toBe('Là maintenant : Hugo (dans ce projet), Nadia.');
  });
});

describe('mention sans avis', () => {
  const poste = [{ id: 'd', label: 'P', here: false, addedAt: '', lastSeenAt: null }];
  const equipe = { kind: 'active', members: ['Hugo', 'Nadia'].map((name) => ({ id: name, name, devices: poste })) } as unknown as TeamOverview;
  const projet = (ouverts: string[], shared = true): TeamProjectView => ({ projectId: 'p1', shared, mine: null, canManage: true, canNameOwners: true, access: ['Hugo', 'Nadia'].map((memberId) => ({ memberId, access: ouverts.includes(memberId) ? { kind: 'owner' } : { kind: 'none' } })) });
  it('dit qui n’en saura rien, et se tait sinon', () => {
    expect(reachNote([{ name: 'Hugo' }], equipe, projet(['Hugo']))).toBeNull();
    expect(reachNote([{ name: 'H. Bernard', aliases: ['Hugo'] }], equipe, projet(['Hugo']))).toBeNull();
    expect(reachNote([{ name: 'Hugo' }, { name: 'Nadia' }], equipe, projet(['Hugo']))).toBe('Nadia ne recevra pas d’avis : ce projet ne lui est pas ouvert dans l’équipe.');
    expect(reachNote([{ name: 'Nadia' }, { name: 'Zoé' }], equipe, projet(['Hugo']))).toBe('Nadia ne recevra pas d’avis : ce projet ne lui est pas ouvert dans l’équipe. Zoé ne recevra pas d’avis : cette personne n’est pas dans l’équipe.');
    expect(reachNote([{ name: 'Hugo' }], equipe, projet([], false))).toBe('Ce projet n’est pas partagé avec l’équipe : personne ne recevra d’avis.');
    expect(reachNote([{ name: 'Moi', self: true }], equipe, projet([]))).toBeNull();
    expect(reachNote([{ name: 'Hugo' }], { kind: 'none' }, projet([], false))).toBeNull();
  });
});

describe('avis du poste', () => {
  const charge = (seqs: number[], plus: Partial<ActivityLoad> = {}): ActivityLoad => ({ identified: true, result: { lines: seqs.map((seq) => ({ seq }) as never), mentionsUnread: false }, mark: null, markAvailable: true, lastSeq: Math.max(0, ...seqs), skipped: { failed: 0 }, team: true, ...plus });
  it('seulement ce qui vient d’arriver, pas encore vu, et dans une équipe', () => {
    expect(arrivedForYou(null, charge([5, 4]))).toBe(0);
    expect(arrivedForYou(charge([4]), charge([7, 6, 4]))).toBe(2);
    expect(arrivedForYou(charge([4]), charge([7, 6, 4], { mark: 6 }))).toBe(1);
    expect(arrivedForYou(charge([4]), charge([4]))).toBe(0);
    expect(arrivedForYou(charge([4]), charge([7], { team: false }))).toBe(0);
    expect(arrivedForYou(charge([4]), charge([7], { seenFailed: true }))).toBe(0);
  });
});

describe('confié par vos collègues', () => {
  it('le plus récent d’abord ; un élément qui n’est plus à l’écran n’y est pas', () => {
    const ligne = (id: string) => ({ p: {}, e: { id } }) as unknown as MyWorkRow;
    const rendu = handedRows([ligne('a'), ligne('b')], [{ itemId: 'a', by: 'Hugo', at: '2026-12-20T08:00:00.000Z' }, { itemId: 'x', by: 'Hugo', at: '2026-12-23T08:00:00.000Z' }, { itemId: 'b', by: null, at: '2026-12-22T08:00:00.000Z' }]);
    expect(rendu.map((r) => [r.e.id, r.by])).toEqual([['b', null], ['a', 'Hugo']]);
  });
});
