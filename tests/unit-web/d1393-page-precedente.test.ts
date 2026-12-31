/** D-1393 : la suite des pages vues, et les touches qui y reviennent. */
import { describe, expect, it } from 'vitest';
import { navTabKeys } from '../../src/renderer/features/projects/current-project-nav';
import type { Route } from '../../src/renderer/shell/navigation';
import { NO_TRAIL, placeKey, placeOf, stay, step, trailKey, trailMouse, visit, withoutGone, type Trail } from '../../src/renderer/shell/trail';

const section = (key: string): Route => ({ kind: 'section', key });
const project = (projectId: string, more: object = {}): Route => ({ kind: 'project', projectId, ...more });
const walk = (...steps: [Route, string?][]): Trail => steps.reduce((t, [route, tab]) => visit(t, placeOf(route, tab)), NO_TRAIL);
const told = (t: Trail): string[] => t.places.map((p, i) => `${i === t.at ? '>' : ''}${p.route.kind === 'project' ? `${p.route.projectId}:${p.route.tab ?? '?'}` : p.route.kind === 'section' ? p.route.key : p.route.kind}`);
const jump = (t: Trail, by: -1 | 1, ...shown: [Route, string?][]): Trail => shown.reduce((u, [route, tab]) => visit(u, placeOf(route, tab)), step(t, by)!.trail);

describe('la suite des pages', () => {
  it('un projet garde sa rubrique, dite un peu après son ouverture', () => {
    const t = walk([{ kind: 'my-work' }], [project('P')], [project('P'), 'cockpit'], [project('P'), 'view:kanban']);
    expect(told(t)).toEqual(['my-work', 'P:cockpit', '>P:view:kanban']);
    expect(step(t, -1)!.route).toEqual({ kind: 'project', projectId: 'P', tab: 'cockpit' });
    expect(step(t, 1)).toBeNull();
  });
  it('en arrière puis en avant, dans un projet et entre deux projets', () => {
    let t = walk([project('P'), 'a'], [project('P'), 'b'], [project('Q')], [project('Q'), 'c']);
    // Le projet demandé s'affiche d'abord avec la rubrique demandée.
    t = jump(t, -1, [project('P', { tab: 'b' })], [project('P', { tab: 'b' }), 'b']);
    expect(told(t)).toEqual(['P:a', '>P:b', 'Q:c']);
    t = jump(t, -1, [project('P', { tab: 'b' }), 'a']);
    expect(told(t)).toEqual(['>P:a', 'P:b', 'Q:c']);
    expect(step(t, -1)).toBeNull();
    t = jump(t, 1, [project('P'), 'b']);
    expect(told(t)).toEqual(['P:a', '>P:b', 'Q:c']);
    // Une page nouvelle efface celles qui suivaient.
    expect(told(visit(t, placeOf(section('all-tasks'), undefined)))).toEqual(['P:a', 'P:b', '>all-tasks']);
  });
  it('une rubrique retirée depuis : la page montrée prend sa place', () => {
    const t = jump(walk([project('P'), 'a'], [section('all-tasks')]), -1, [project('P', { tab: 'a' }), 'cockpit']);
    expect(told(t)).toEqual(['>P:cockpit', 'all-tasks']);
  });
  it('la page demandée d’abord, puis celle qui s’affiche : la rubrique retirée ne laisse aucun pas', () => {
    const vers = (tab: string): [Route, string?][] => [[project('P', { tab: 'x' })], [project('P', { tab: 'x' }), tab]];
    let t = jump(walk([section('all-tasks')], [project('P'), 'x'], [project('Q'), 'c']), -1, ...vers('cockpit'));
    expect(told(t)).toEqual(['all-tasks', '>P:cockpit', 'Q:c']);
    expect(step(t, -1)!.route).toEqual(section('all-tasks'));
    // La page montrée était déjà la voisine : elle ne se répète pas.
    t = jump(walk([section('all-tasks')], [project('P'), 'cockpit'], [project('P'), 'x'], [project('Q'), 'c']), -1, ...vers('cockpit'));
    expect(told(t)).toEqual(['all-tasks', '>P:cockpit', 'Q:c']);
    // Toujours là, elle se rouvre comme avant.
    t = jump(walk([project('P'), 'x'], [project('Q'), 'c']), -1, ...vers('x'));
    expect(told(visit(t, placeOf(project('P', { tab: 'x' }), 'b')))).toEqual(['P:x', '>P:b']);
  });
  it('dans le projet affiché, une rubrique retirée cède sa place à la première ; on remonte plus loin', () => {
    const t = walk([section('all-tasks')], [project('P'), 'x'], [project('P'), 'cockpit']);
    const sans = withoutGone(t, 'P', ['cockpit', 'b']);
    expect(told(sans)).toEqual(['all-tasks', '>P:cockpit']);
    expect(step(sans, -1)!.route).toEqual(section('all-tasks'));
    expect(told(withoutGone(walk([project('P'), 'x'], [project('P'), 'b']), 'P', ['cockpit', 'b']))).toEqual(['P:cockpit', '>P:b']);
    // Seule page du chemin : plus rien à remonter.
    expect(step(withoutGone(walk([project('P'), 'x'], [project('P'), 'cockpit']), 'P', ['cockpit']), -1)).toBeNull();
    // Un autre projet, ou un menu pas encore lu : rien ne change.
    expect(withoutGone(t, 'Q', ['cockpit'])).toBe(t);
    expect(withoutGone(t, 'P', [])).toBe(t);
  });
  it('les rubriques ouvrables d’un projet, affichage par affichage', () => {
    const groups = [{ key: 'g', label: 'G', tabs: [{ key: 'cockpit', label: 'Tableau de bord' }, { key: 'type:action', label: 'Actions', views: [{ key: 'type:action' }, { key: 'view:kanban' }] }] }];
    expect(navTabKeys({ groups })).toEqual(['cockpit', 'type:action', 'view:kanban']);
  });
  it('la personne garde sa saisie : rien ne bouge, et la suite reste juste', () => {
    const before = walk([section('a')], [section('b')]);
    const kept = stay(step(before, -1)!.trail);
    expect(kept).toEqual(before);
    expect(told(visit(kept, placeOf(section('c'), undefined)))).toEqual(['a', 'b', '>c']);
  });
  it('une fiche ouverte depuis « Toutes les tâches » ne laisse pas de pas', () => {
    const visitP = project('P', { itemId: 'i', returnTo: 'all-tasks' });
    const t = walk([{ kind: 'my-work' }], [section('all-tasks')], [visitP], [visitP, 'cockpit'], [section('all-tasks')]);
    expect(told(t)).toEqual(['my-work', '>all-tasks']);
    // Restée dans le projet, la personne y a une page comme une autre.
    expect(told(walk([section('all-tasks')], [visitP], [visitP, 'cockpit'], [visitP, 'view:kanban']))).toEqual(['all-tasks', 'P:cockpit', '>P:view:kanban']);
  });
  it('repères et fiches ne comptent pas ; cinquante pages au plus', () => {
    expect(placeKey(placeOf({ kind: 'section', key: 'x', anchor: 'y' }, undefined))).toBe(placeKey(placeOf(section('x'), undefined)));
    expect(placeOf({ kind: 'my-work', anchor: 'i' }, undefined)).toEqual({ route: { kind: 'my-work' } });
    const t = walk(...Array.from({ length: 80 }, (_, i): [Route] => [section(`s${i}`)]));
    expect([t.places.length, t.at, step(t, -1)!.route]).toEqual([50, 49, section('s78')]);
  });
});

describe('les touches', () => {
  const key = (over: object) => trailKey({ key: 'ArrowLeft', altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, isComposing: false, defaultPrevented: false, target: null, ...over });
  it('Alt + flèche, sauf là où ces touches servent à autre chose', () => {
    expect([key({}), key({ key: 'ArrowRight' }), key({ key: 'BrowserBack', altKey: false }), key({ key: 'BrowserForward', altKey: false })]).toEqual([-1, 1, -1, 1]);
    for (const over of [{ altKey: false }, { ctrlKey: true }, { shiftKey: true }, { repeat: true }, { defaultPrevented: true }, { key: 'ArrowUp' }]) expect(key(over)).toBeNull();
    expect(key({ target: { closest: () => ({}) } })).toBeNull();
    expect(key({ target: { closest: () => null } })).toBe(-1);
  });
  it('les boutons de côté de la souris', () => {
    expect([0, 1, 2, 3, 4].map((button) => trailMouse({ button, defaultPrevented: false }))).toEqual([null, null, null, -1, 1]);
  });
});
