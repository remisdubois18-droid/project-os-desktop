/**
 * planning-17, limite laissée par la première série (relecture d'ensemble) — la liste sous le diagramme au clavier : ses boutons étaient `disabled` pendant
 * une écriture, et ses formulaires se fermaient avec le focus ; il revenait au début de la page. La vraie `GanttView`, dont l'essai tient les écritures.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PetitEvent, type PetitElement } from '../helpers/petit-dom';
import { ganttItem, ganttLink, ganttScreen } from './vue-gantt';

vi.mock('@svar-ui/react-gantt', () => ({ Gantt: () => null, registerScaleUnit: () => undefined }));

const screen = await ganttScreen();
const { person, button, doc } = screen;
/** Case du tableau qui a le focus, ou qui contient ce qui l'a : sa ligne et sa colonne. */
const cell = () => {
  const at = doc.activeElement.closest('td, th');
  return at && [at.closest('tr')!.getAttribute('data-row-id'), screen.part('gantt-table')!.querySelectorAll('th[scope="col"]')[at.cellIndex]!.textContent];
};
const focus = (el: PetitElement | null) => el!.focus();
/** Entrée dans un champ, ou sur le bouton d'envoi : le formulaire part. */
const send = () => screen.submit(doc.activeElement.closest('form')!);
const PREDECESSORS = ['i2', 'Prédécesseurs'];

beforeEach(() =>
  screen.open([ganttItem(1, 'Poncer', '2027-02-01', '2027-02-02'), ganttItem(2, 'Peindre', '2027-02-03', '2027-02-04'), ganttItem(3, 'Vernir', '2027-02-02', '2027-02-03'), { ...ganttItem(4, 'Livrer', '', ''), fields: {} }], [ganttLink(2, 1)]),
);
afterEach(() => screen.leave());

describe('le focus reste dans la liste pendant l’écriture et après elle', () => {
  it.each(['le champ « Décalage »', 'le bouton « Enregistrer le lien »'])('« Changer… » un lien, envoyé depuis %s', async (from) => {
    focus(button('Changer le type ou le décalage du lien vers A-1'));
    await person.key('Enter');
    focus(screen.part('gantt-change-lag'));
    await person.type('2');
    if (from.includes('bouton')) focus(button('Enregistrer le lien'));
    await send();
    expect(screen.written.map((w) => w.method)).toEqual(['links.update']);
    expect(cell()).toEqual(PREDECESSORS);
    await screen.finish();
    expect(screen.part('gantt-pred-text')!.textContent).toBe('A-1 (fin → début, + 2 j)');
    expect(cell()).toEqual(PREDECESSORS);
    // La suite se trouve là où on était : Tab mène au lien de cette ligne.
    await person.key('Tab');
    expect(screen.here()).toBe('Changer le type ou le décalage du lien vers A-1');
  });

  it('« Fermer » sans rien changer', async () => {
    focus(button('Changer le type ou le décalage du lien vers A-1'));
    await person.key('Enter');
    focus(screen.part('gantt-change-lag')!.closest('form')!.querySelectorAll('button').at(-1)!);
    await person.key('Enter');
    expect([cell(), screen.written]).toEqual([PREDECESSORS, []]);
  });

  it('un lien retiré : son bouton l’a jusqu’à la fin, puis la case qui le portait', async () => {
    focus(button('Retirer le lien vers A-1'));
    await person.key('Enter');
    expect(screen.here()).toBe('Retirer le lien vers A-1');
    // Entrée de nouveau pendant l'écriture : dit, jamais relancé.
    await person.key('Enter');
    expect([screen.written.length, screen.said()]).toEqual([1, 'Un changement est en cours : réessayez dans un instant.']);
    await screen.finish();
    expect([cell(), doc.activeElement.textContent]).toEqual([PREDECESSORS, 'aucun']);
  });

  it('un lien ajouté : « Ajouter le lien » le garde', async () => {
    for (const [testId, value] of [['gantt-link-succ', 'i3'], ['gantt-link-pred', 'i1']] as const) {
      const select = screen.part(testId)!;
      Object.assign(select, { value });
      select.dispatchEvent(new PetitEvent('change'));
      await screen.calm();
    }
    focus(button('Ajouter le lien'));
    await send();
    expect([screen.written.map((w) => w.method), screen.here()]).toEqual([['links.create'], 'Ajouter le lien']);
    await screen.finish();
    expect(screen.here()).toBe('Ajouter le lien');
  });

  it('un avancement enregistré : la case « % achevé » de la ligne', async () => {
    // Une tâche passée : un début réel ne peut pas être après aujourd'hui.
    screen.items = screen.items.map((i) => (i.id === 'i1' ? { ...i, fields: { debut: '2026-02-02', echeance: '2026-02-03' } } : i));
    await screen.draw();
    focus(button('Saisir l’avancement réel de A-1'));
    await person.key('Enter');
    await screen.calm(); // l'ouverture passe par la garde des saisies en cours
    await person.type('40');
    focus(screen.part('gantt-progress-submit'));
    await send();
    expect([screen.written.map((w) => w.method), screen.here()]).toEqual([['items.setProgress'], 'gantt-progress-submit']);
    await screen.finish();
    expect(cell()).toEqual(['i1', '% achevé']);
  });

  it('un élément planifié quitte « Non planifiés » : le Gantt', async () => {
    focus(button('Planifier A-4'));
    await person.key('Enter');
    expect(screen.here()).toBe('Planifier A-4 à partir d’aujourd’hui');
    await screen.finish();
    expect(screen.here()).toBe('gantt-view');
  });

  it('un recalcul appliqué : son bouton, pendant l’écriture aussi', async () => {
    screen.items = screen.items.map((i) => (i.id === 'i2' ? { ...i, fields: { debut: '2027-02-01', echeance: '2027-02-01' } } : i));
    await screen.draw();
    focus(screen.part('gantt-recalc-open'));
    await person.key('Enter');
    focus(screen.part('gantt-recalc-apply'));
    await person.key('Enter');
    expect([screen.written.map((w) => w.method), screen.here()]).toEqual([['items.update'], 'gantt-recalc-open']);
    await screen.finish();
    expect(screen.here()).toBe('gantt-recalc-open');
  });
});
