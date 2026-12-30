/** D-1393 (UC-16) : règles de la fenêtre « à côté », sans l'ouvrir. */
import { describe, expect, it } from 'vitest';
import type { ProjectTeamRights } from '../../src/core/contracts/entities';
import { closedNote, hasTeamRight, isBeside, isShared, ownsProject, projectWritable, shownBeside, teamRightNote } from '../../src/core/domain/project-writable';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { BESIDE_METHODS, sideBySide, stillAt } from '../../src/core/ui/beside';
import { launchRequestOf, parseBesideRequest, parseLaunchRequest } from '../../src/core/ui/launch-request';
import { projectBeside } from '../../src/renderer/shell/beside/use-beside';

const ID = '3f2b8c1e-5d47-4a6b-9c0d-1e2f3a4b5c6d';
const equipe = (closed?: ProjectTeamRights['closed']): ProjectTeamRights => ({
  owner: true,
  rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'delete'])) as ProjectTeamRights['rights'],
  ...(closed ? { closed } : {}),
});

type Montre = { teamRights?: ProjectTeamRights };

describe('projet montré à côté', () => {
  it('rien ne s’y modifie, même pour la personne responsable', () => {
    for (const p of [{ status: 'active' as const }, { status: 'active' as const, teamRights: equipe() }]) {
      const vu = shownBeside(p);
      expect(projectWritable(p)).toBe(true);
      expect(projectWritable(vu)).toBe(false);
      expect(TEAM_RUBRICS.some((r) => hasTeamRight(vu, r))).toBe(false);
      expect(ownsProject(vu)).toBe(false);
      expect(teamRightNote(vu, 'budget')).toBe('Cette fenêtre montre le projet en lecture. Pour le modifier, ouvrez-le dans la fenêtre principale.');
      expect(isBeside(p)).toBe(false);
      expect(isBeside(vu)).toBe(true);
    }
  });
  it('« Partagé » reste vrai pour un projet d’équipe, et lui seul', () => {
    expect(isShared(shownBeside<Montre>({}))).toBe(false);
    expect(isShared(shownBeside<Montre>({ teamRights: equipe() }))).toBe(true);
  });
  it('un projet fermé à cet ordinateur garde sa propre raison', () => {
    const parti = { why: 'left' as const, at: null, removable: true };
    const vu = shownBeside({ teamRights: equipe(parti) });
    expect(teamRightNote(vu)).toBe(closedNote(parti));
    expect(isShared(vu)).toBe(true);
  });
});

describe('partage de l’écran', () => {
  it('deux moitiés qui se touchent, sur l’écran de la fenêtre', () => {
    expect(sideBySide({ x: 1920, y: 24, width: 1367, height: 744 })).toEqual({
      main: { x: 1920, y: 24, width: 683, height: 744 },
      beside: { x: 2603, y: 24, width: 684, height: 744 },
    });
  });
  it('trop étroit pour deux : la fenêtre principale ne bouge pas', () => {
    expect(sideBySide({ x: 0, y: 0, width: 1279, height: 800 })).toBeNull();
    expect(sideBySide({ x: 0, y: 0, width: 1280, height: 800 })).not.toBeNull();
  });
  it('déplacée depuis par la personne, à quelques points près', () => {
    const place = { x: 0, y: 0, width: 960, height: 1040 };
    expect(stillAt({ x: -8, y: 0, width: 976, height: 1048 }, place)).toBe(true);
    expect(stillAt({ x: 0, y: 0, width: 1200, height: 1040 }, place)).toBe(false);
  });
});

describe('demandes de cette fenêtre', () => {
  it('un projet et une rubrique, rien d’autre', () => {
    expect(parseBesideRequest({ projectId: ID, tab: 'type:action', kind: 'item', itemId: ID })).toEqual({ kind: 'project', projectId: ID, tab: 'type:action' });
    expect(parseBesideRequest({ projectId: ID, tab: '<b>' })).toEqual({ kind: 'project', projectId: ID });
    for (const faux of [null, 'x', {}, { projectId: 'x' }, { projectId: 3 }, { projectId: `${ID}\n` }]) expect(parseBesideRequest(faux)).toBeNull();
    expect(parseLaunchRequest({ kind: 'project', projectId: ID })).toEqual({ kind: 'project', projectId: ID });
  });
  it('aucun lien venu de l’extérieur ne porte cette demande', () => {
    expect(launchRequestOf([`project-os://project/${ID}`])).toBeNull();
    expect(launchRequestOf(['--geste=project'])).toBeNull();
  });
  it('les appels permis ne contiennent aucun verbe d’écriture', () => {
    expect([...BESIDE_METHODS].filter((m) => /\.(add|create|update|remove|delete|set(?![a-z])|save|export|open[A-Z]?$|import|send|choose|move|undo|restore|archive$|close$|publish|apply|write|discard|keep|run|begin|finish)/.test(m))).toEqual([]);
  });
});

describe('projet proposé', () => {
  const actifs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('le dernier autre projet ouvert, sinon le premier autre projet actif', () => {
    expect(projectBeside('a', ['a', 'c', 'b'], actifs)).toBe('c');
    expect(projectBeside('a', ['a', 'z'], actifs)).toBe('b');
    expect(projectBeside('a', ['a'], [{ id: 'a' }])).toBeNull();
    expect(projectBeside(null, [], [])).toBeNull();
  });
});
