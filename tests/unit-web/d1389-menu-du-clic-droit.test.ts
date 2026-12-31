/** D-1389 : retrouver l'élément sous le clic droit, quel que soit l'affichage. */
import { expect, test } from 'vitest';
import type { Item, Project, ProjectTeamRights } from '../../src/core/contracts/entities';
import { closedNote, shownBeside } from '../../src/core/domain/project-writable';
import { simpleMethod } from '../../src/core/methods/builtin';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { carrierOf, itemMenuEntries } from '../../src/renderer/features/projects/item-menu/ItemMenu';

test('chaque affichage écrit l’élément à sa façon, le menu le retrouve', () => {
  expect(carrierOf({ itemId: 'i1', itemRef: 'A-1' })).toEqual({ id: 'i1', ref: 'A-1' });
  expect(carrierOf({ itemRef: 'A-1' })).toEqual({ id: undefined, ref: 'A-1' });
  expect(carrierOf({ planRow: 'i2' }).id).toBe('i2');
  expect(carrierOf({ spanOf: 'i3' }).id).toBe('i3');
  // La barre du Gantt (SVAR) écrit « : » devant l'identifiant.
  expect(carrierOf({ taskId: ':i4' }).id).toBe('i4');
  expect(carrierOf({})).toEqual({ id: undefined, ref: undefined });
});

const tache = { id: 'i1', ref: 'A-1', typeKey: 'action', state: 'todo', fields: {} } as unknown as Item;
const entrees = (projet: Partial<Project>, copyLink: (() => void) | null = () => undefined) =>
  itemMenuEntries({ id: 'p', status: 'active', ...projet } as Project, simpleMethod, tache, { open: () => undefined, copyLink, check: () => undefined, ask: () => undefined });
const eteintes = (projet: Partial<Project>) => entrees(projet).filter((e) => e.disabled);

test('un geste qui n’est pas permis reste écrit, éteint, avec sa raison ; « Mettre à la corbeille… » aussi', () => {
  expect(eteintes({})).toEqual([]);
  const tous = entrees({}).map((e) => e.key);
  expect(tous).toContain('delete');

  const clos = eteintes({ status: 'closed' });
  expect(clos.map((e) => e.key)).toEqual(tous.filter((k) => k !== 'open' && k !== 'link'));
  expect(clos.at(-1)!.disabled).toContain('Ce projet est clôturé');

  const modifier: ProjectTeamRights = { owner: false, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'edit'])) as ProjectTeamRights['rights'] };
  const sansSuppression = eteintes({ teamRights: modifier });
  expect(sansSuppression.map((e) => e.key)).toEqual(['delete']);
  expect(sansSuppression[0]!.disabled).toBeTruthy();
});

test('fenêtre « à côté » (D-1393) : tout est éteint sauf ouvrir, et le lien ne se copie pas', () => {
  const montrees = entrees(shownBeside<Partial<Project>>({ status: 'active' }), null);
  expect(montrees.map((e) => e.key)).not.toContain('link');
  expect(montrees.filter((e) => !e.disabled).map((e) => e.key)).toEqual(['open']);
  expect(montrees.at(-1)).toMatchObject({ key: 'delete', disabled: closedNote({ why: 'beside', at: null, removable: false }) });
});
