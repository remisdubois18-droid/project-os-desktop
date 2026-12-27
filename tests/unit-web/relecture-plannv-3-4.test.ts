/**
 * Relecture d'ensemble : ce que dit la vraie `GanttView` (`vue-gantt.ts`).
 * - plannv-3 : une tâche qui dépend d'une tâche masquée par le filtre disait « Prédécesseurs : aucun » ;
 * - plannv-4 : le nombre d'éléments critiques du haut ne disait pas qu'il ne compte pas les parents, marqués « oui » dans la liste ;
 * - G-planning-12 : tout retard sur un lien se disait « commence … avant la fin de … », même entre deux débuts, deux fins, ou avec un décalage ;
 * - G-planning-13 : « Enregistrer une référence… » renvoyait à la rubrique « Références du planning » même quand la méthode ne l'a pas.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { ganttDef, ganttItem as item, ganttLink as link, ganttScreen } from './vue-gantt';

vi.mock('@svar-ui/react-gantt', () => ({ Gantt: () => null, registerScaleUnit: () => undefined }));

const screen = await ganttScreen();
const { rememberFilter } = await import('../../src/renderer/features/projects/projectNavAdapter');
const { EMPTY_FILTER } = await import('../../src/renderer/features/projects/views/kanban-filter');
const texts = (testId: string) => screen.doc.body.querySelectorAll(`[data-testid="${testId}"]`).map((e) => e.textContent);
/** Prédécesseurs dits dans la ligne d'une tâche. */
const preds = (n: number) => screen.row(n).querySelectorAll('ul.gantt-preds li').map((li) => li.textContent);

afterEach(async () => {
  rememberFilter('p', 'local', EMPTY_FILTER);
  await screen.leave();
});

describe('plannv-3 : prédécesseur sans ligne', () => {
  const two = [item(1, 'Amont', '2027-01-04', '2027-01-05'), item(2, 'Aval', '2027-01-06', '2027-01-07')];
  it('masqué par le filtre : nommé, et dit masqué', async () => {
    rememberFilter('p', 'local', { ...EMPTY_FILTER, text: 'Aval' });
    await screen.open(two, [link(2, 1)]);
    expect(screen.row(1)).toBeNull();
    expect(preds(2)).toEqual(['A-1 (masqué)']);
  });
});

describe('plannv-4 : éléments critiques', () => {
  const lot = [item(1, 'Lot', '2027-01-04', '2027-01-05'), item(2, 'Souder', '2027-01-04', '2027-01-05', { parentId: 'i1' }), item(3, 'Libre', '2027-01-04', '2027-01-04'), item(4, 'Monter', '2027-01-06', '2027-01-07')];
  const count = () => texts('gantt-critical').filter((t) => t === 'oui').length;
  it('le nombre dit les parents qu’il ne compte pas : le compte des « oui » s’explique', async () => {
    await screen.open(lot, [link(4, 1)]);
    expect(count()).toBe(3);
    expect(screen.part('gantt-plan-finish')!.textContent.trim()).toBe('Fin du planning : 07/01/2027 ; 2 éléments critiques, sans compter 1 élément parent.');
  });
  it('sans parent critique : la phrase d’avant', async () => {
    await screen.open(lot.map(({ parentId: _parent, ...i }) => i as Item), [link(4, 2)]);
    expect(screen.part('gantt-plan-finish')!.textContent.trim()).toBe('Fin du planning : 07/01/2027 ; 2 éléments critiques.');
  });
});

describe('G-planning-12 : retards, selon le lien', () => {
  // A-1 va du lundi 11 au mercredi 13 janvier ; A-2 est trop tôt pour chacun de ces liens.
  const late = async (start: string, end: string, timing: Partial<Link>) => {
    await screen.open([item(1, 'Avant', '2027-01-11', '2027-01-13'), item(2, 'Après', start, end)], [link(2, 1, timing)]);
    return screen.part('gantt-late')?.querySelectorAll('li').map((li) => li.textContent) ?? [];
  };
  it.each([
    ['fin → début', '2027-01-13', '2027-01-15', {}, 'A-2 commence 1 jour de travail avant la fin de A-1.'],
    ['début → début', '2027-01-07', '2027-01-15', { dependencyType: 'ss' }, 'A-2 commence 2 jours de travail avant le début de A-1.'],
    ['fin → fin', '2027-01-11', '2027-01-12', { dependencyType: 'ff' }, 'A-2 finit 1 jour de travail avant la fin de A-1.'],
    ['début → fin', '2027-01-05', '2027-01-06', { dependencyType: 'sf' }, 'A-2 finit 2 jours de travail avant le début de A-1.'],
    ['un décalage', '2027-01-15', '2027-01-18', { lagDays: 3 }, 'A-2 commence 2 jours de travail trop tôt pour son lien avec A-1 (fin → début, + 3 jours).'],
    ['un chevauchement permis', '2027-01-11', '2027-01-12', { dependencyType: 'ff', lagDays: -1 }, null],
    ['une fin et un décalage', '2027-01-11', '2027-01-13', { dependencyType: 'ff', lagDays: 1 }, 'A-2 finit 1 jour de travail trop tôt pour son lien avec A-1 (fin → fin, + 1 jour).'],
  ])('%s', async (_name, start, end, timing, sentence) => {
    expect(await late(start, end, timing as Partial<Link>)).toEqual(sentence === null ? [] : [sentence]);
  });
});

describe('G-planning-13 : renvois à une rubrique', () => {
  const change = { key: 'demande', label: 'Demande', traits: ['change'], fields: [], roles: {} };
  const hint = async (def: MethodDefinition) => {
    await screen.open([item(1, 'Poncer', '2027-01-04', '2027-01-05')], [], def);
    await screen.person.click(screen.button('Autres gestes sur le planning'));
    await screen.person.click(screen.button('Enregistrer une référence'));
    return screen.part('gantt-ref-capture-form')!.querySelector('p')!.textContent;
  };
  it('« Références du planning » n’est citée que si la méthode l’affiche', async () => {
    expect(await hint(ganttDef)).toBe('La référence garde les dates de tous les éléments du projet ; elle ne sera jamais modifiée.');
    await screen.leave();
    expect(await hint({ ...ganttDef, objectTypes: [...ganttDef.objectTypes, change] } as unknown as MethodDefinition)).toMatch(/ Retrouvez-la aussi dans la rubrique « Références du planning »\.$/);
  });
  it('« Étapes et jalons » aussi, dans l’aide du planning', async () => {
    await screen.open([item(1, 'Poncer', '2027-01-04', '2027-01-05')]);
    expect(screen.part('gantt-rule')!.textContent).not.toContain('Étapes et jalons');
    await screen.leave();
    await screen.open([item(1, 'Poncer', '2027-01-04', '2027-01-05')], [], { ...ganttDef, phases: [{ key: 'a', label: 'Étude' }] } as unknown as MethodDefinition);
    expect(screen.part('gantt-rule')!.textContent).toContain('la rubrique « Étapes et jalons »');
  });
});
