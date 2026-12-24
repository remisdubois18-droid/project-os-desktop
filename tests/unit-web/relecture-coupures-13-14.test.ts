/**
 * Relecture d'ensemble, saisies du Gantt sur un poste lent ou à plusieurs, dans la vraie `GanttView` (`vue-gantt.ts`) :
 * - coupures-13 : au pied du planning, le titre tapé pendant l'enregistrement du précédent était effacé, et Entrée ignorée ;
 * - coupures-14 : une case remplaçait sans rien dire une valeur changée ailleurs pendant la saisie.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PetitElement } from '../helpers/petit-dom';
import { ganttItem, ganttLink, ganttScreen } from './vue-gantt';

vi.mock('@svar-ui/react-gantt', () => ({ Gantt: () => null, registerScaleUnit: () => undefined }));

const screen = await ganttScreen();
const { person, button, said } = screen;
const foot = () => screen.part('plan-add') as PetitElement & { value: string };
/** Titre tapé puis Entrée, qui envoie le formulaire. */
const add = async (title: string) => {
  await person.type(title);
  await screen.submit(foot().closest('form')!);
};
const titles = () => screen.written.filter((w) => w.method === 'items.create').map((w) => w.params.title);
const created = () => screen.items.slice(2).map((i) => i.title);

beforeEach(() => screen.open([ganttItem(1, 'Poncer', '2027-02-01', '2027-02-02'), ganttItem(2, 'Peindre', '2027-02-03', '2027-02-04')], [ganttLink(2, 1)]));
afterEach(() => screen.leave());

describe('coupures-13 : ajouts à la suite au pied du planning', () => {
  it('trois titres tapés sans attendre : trois lignes, chacune avec son titre entier, dans l’ordre', async () => {
    foot().focus();
    await add('Alpha');
    expect(foot().value).toBe('');
    await add('Bravo');
    // La suite se tape pendant que la première s'enregistre : rien n'est effacé, rien n'est collé.
    await person.type('Char');
    await screen.finish();
    expect([foot().value, titles()]).toEqual(['Char', ['Alpha', 'Bravo']]);
    await add('Charlie');
    await screen.finish();
    await screen.finish();
    expect([foot().value, titles(), created()]).toEqual(['', ['Alpha', 'Bravo', 'Charlie'], ['Alpha', 'Bravo', 'Charlie']]);
    expect(screen.here()).toBe('Ajouter une tâche au planning');
  });

  it('Entrée pendant une autre écriture du planning : la ligne attend son tour, elle n’est pas ignorée', async () => {
    await person.click(button('Fin de A-2'));
    await person.type('2027-02-08');
    await person.click(foot());
    expect(screen.written.map((w) => w.method)).toEqual(['items.update']);
    await add('Alpha');
    expect([foot().value, titles()]).toEqual(['', []]);
    await screen.finish();
    expect(titles()).toEqual(['Alpha']);
    await screen.finish();
    expect(created()).toEqual(['Alpha']);
  });

  it('un titre refusé revient dans le champ, sans se coller à celui qu’on tape ; la raison est dite', async () => {
    foot().focus();
    await add('Alpha');
    await screen.finish('Projet fermé.');
    expect([foot().value, said()]).toEqual(['Alpha', 'Le changement n’a pas été enregistré : Projet fermé.']);
    await add('Alpha');
    await person.type('Bra');
    await screen.finish('Projet fermé.');
    expect(foot().value).toBe('Bra');
    await add('Bravo');
    expect(foot().value).toBe('Alpha');
  });

  it('quitter le Gantt juste après Entrée : les titres envoyés sont créés', async () => {
    foot().focus();
    await add('Alpha');
    await add('Bravo');
    await screen.leave();
    await screen.finish();
    await screen.finish();
    expect(created()).toEqual(['Alpha', 'Bravo']);
  });
});

describe('coupures-14 : une valeur changée ailleurs pendant la saisie n’est pas remplacée', () => {
  const elsewhere = async (fields: Record<string, string>) => {
    screen.items = screen.items.map((i) => (i.id === 'i2' ? { ...i, fields: { ...i.fields, ...fields }, rev: i.rev + 1 } : i));
    await screen.draw();
  };

  it.each([
    ['Fin', '2027-02-10', { echeance: '2027-02-12' }, '12/02/2027'],
    ['Début', '2027-02-02', { debut: '2027-02-04' }, '04/02/2027'],
    ['Durée', '4', { echeance: '2027-02-05' }, '3 j'],
  ])('%s : dite comme dans la Liste, l’autre valeur reste, et une nouvelle saisie s’enregistre', async (cell, typed, fields, now) => {
    if (cell === 'Durée') for (let i = 0; i < 6; i++) await widen();
    await person.click(button(`${cell} de A-2`));
    await person.type(typed);
    await elsewhere(fields);
    await person.key('Enter');
    expect(screen.written).toEqual([]);
    expect(said()).toBe('Rien n’a changé. 1 élément laissé de côté : A-2 (a changé depuis).');
    expect(screen.here()).toBe(`${cell} de A-2 : ${now}. Changer`);
    await person.key('Enter');
    await person.type(typed);
    await person.key('Enter');
    expect(screen.written.map((w) => w.method)).toEqual(['items.update']);
  });
  const widen = async () => {
    screen.doc.body.querySelector('[role="separator"]')!.focus();
    await person.key('ArrowRight');
  };

  it('la même valeur des deux côtés, ou une saisie laissée telle quelle : rien à écrire, rien à dire', async () => {
    await person.click(button('Fin de A-2'));
    await person.type('2027-02-12');
    await elsewhere({ echeance: '2027-02-12' });
    await person.key('Enter');
    await person.key('Enter');
    await elsewhere({ echeance: '2027-02-15' });
    await person.key('Enter');
    expect([screen.written, said()]).toEqual([[], '']);
  });

  it('un lien changé ailleurs pendant « Changer… » : de même, le lien de l’autre reste', async () => {
    await person.click(button('Changer le type ou le décalage du lien vers A-1'));
    (screen.part('gantt-change-lag') as PetitElement).focus();
    await person.type('3');
    screen.links = [ganttLink(2, 1, { dependencyType: 'ss' })];
    await screen.draw();
    await screen.submit(screen.part('gantt-change-lag')!.closest('form')!);
    expect([screen.written, said()]).toEqual([[], 'Le changement n’a pas été enregistré : le lien a été changé depuis']);
    expect(screen.part('gantt-pred-text')!.textContent).toBe('A-1 (début → début, 0 j)');
  });
});
