/**
 * planning-17 (relecture d'ensemble) — tableau du Gantt au clavier : Entrée sans rien changer rouvrait la case, et le focus se perdait après une
 * modification. La vraie `PlanTable` est rendue et pilotée au clavier dans un petit document (`helpers/petit-dom.ts`), qui joue l'effet d'une touche
 * comme le navigateur : après `keydown`, sur l'élément qui a alors le focus. L'essai tient le rôle de la vue : il dit quand l'écriture finit.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gestures, installPetitDocument, PetitEvent, settle, type PetitElement } from '../helpers/petit-dom';
import type { PlanTableProps, PlanTableRow } from '../../src/renderer/features/projects/views/PlanTable';

const doc = installPetitDocument();
const { createRoot } = await import('react-dom/client');
const { PeopleContext } = await import('../../src/renderer/components/people-context');
const { PlanTable, PlanQuickAdd, PLAN_ADD } = await import('../../src/renderer/features/projects/views/PlanTable');

const row = (n: number, more: Partial<PlanTableRow> = {}): PlanTableRow => ({
  id: `t${n}`, ref: `A-${n}`, title: `Tâche ${n}`, level: 1, fixed: false, phase: false, parent: false, milestone: false, cancelled: false, done: false,
  start: '2027-02-01', end: '2027-02-03', days: 3, percent: 0, person: 'Alix', personEditable: true, blocked: null, late: false, alert: null, ...more,
});
const person = gestures(doc);
const chart = { current: null as PetitElement | null };
let root: ReturnType<typeof createRoot>;
let shown: { rows: PlanTableRow[]; busy: boolean };
let asked: [string, string, string | null][];

const show = async (next: Partial<typeof shown> = {}) => {
  shown = { ...shown, ...next };
  // Comme la vue : une saisie lance l'écriture, et tout le tableau est occupé jusqu'à sa fin.
  const ask = (what: string) => (id: string, value: string | null) => {
    asked.push([what, id, value]);
    void show({ busy: true });
  };
  const props = { ...shown, width: 760, onWidth: () => undefined, chart, chartKey: 'clair', corner: null, onOpen: () => undefined, onFold: () => undefined, onStart: ask('début'), onEnd: ask('fin'), onDuration: ask('durée'), onPercent: ask('avancement'), onPerson: ask('personne') };
  root.render(createElement(PeopleContext.Provider, { value: [{ name: 'Alix' }, { name: 'Brune' }] }, createElement(PlanTable, props as unknown as PlanTableProps)));
  await settle();
};
const change = (n: number, more: Partial<PlanTableRow>) => shown.rows.map((r) => (r.id === `t${n}` ? { ...r, ...more } : r));
/** Ce qui a le focus, tel qu'un lecteur d'écran le nomme ; « la page » : focus perdu. */
const here = (): string => (doc.activeElement === doc.body ? 'la page' : (doc.activeElement.getAttribute('aria-label') ?? doc.activeElement.textContent));
const field = () => doc.activeElement.tagName === 'INPUT';
const named = (start: string) => doc.body.querySelectorAll('button').find((b) => (b.getAttribute('aria-label') ?? '').startsWith(start))!;

beforeEach(async () => {
  const host = doc.createElement('div');
  doc.body.appendChild(host);
  root = createRoot(host as unknown as Element);
  chart.current = null;
  asked = [];
  shown = { rows: [1, 2, 3].map((n) => row(n)), busy: false };
  await show();
});
afterEach(async () => {
  root.unmount();
  await settle();
  doc.body.textContent = '';
});

describe('Entrée et Échap', () => {
  it('Entrée sans rien changer ferme la case, sans rien écrire, et le focus y reste', async () => {
    named('Durée de A-2').focus();
    await person.key('Enter');
    expect([field(), here()]).toEqual([true, 'Durée de A-2']);
    await person.key('Enter');
    expect([field(), here()]).toEqual([false, 'Durée de A-2 : 3 j. Changer']);
    expect(asked).toEqual([]);
  });

  it('Entrée tenue enfoncée ouvre la case une fois ; tenue après la saisie, elle ne la rouvre pas', async () => {
    named('Durée de A-2').focus();
    await person.key('Enter');
    await person.key('Enter', { repeat: true });
    expect(field()).toBe(true);
    await person.key('Enter');
    await person.key('Enter', { repeat: true });
    expect(field()).toBe(false);
  });

  it('Échap abandonne la saisie et garde le focus', async () => {
    named('Fin de A-1').focus();
    await person.key('Enter');
    await person.type('2027-02-09');
    await person.key('Escape');
    expect([field(), here(), asked]).toEqual([false, 'Fin de A-1 : 03/02/2027. Changer', []]);
  });
});

describe('le focus reste dans la case corrigée', () => {
  it('pendant l’écriture, à sa fin, et Tab passe à la case suivante', async () => {
    named('Durée de A-2').focus();
    await person.key('Enter');
    await person.type('5');
    await person.key('Enter');
    expect(asked).toEqual([['durée', 't2', '5']]);
    expect([shown.busy, here()]).toEqual([true, 'Durée de A-2 : 3 j. Changer']);
    // Pendant l'écriture, la case ne s'ouvre pas : les dates bougent peut-être.
    await person.key('Enter');
    expect(field()).toBe(false);
    await show({ busy: false, rows: change(2, { days: 5, end: '2027-02-05' }) });
    expect(here()).toBe('Durée de A-2 : 5 j. Changer');
    await person.key('Tab');
    expect(here()).toBe('Avancement de A-2 : 0 %. Changer');
  });

  it('quand l’écriture échoue', async () => {
    named('Fin de A-2').focus();
    await person.key('Enter');
    await person.type('2027-02-09');
    await person.key('Enter');
    await show({ busy: false });
    expect(here()).toBe('Fin de A-2 : 03/02/2027. Changer');
  });

  it('quand Tab enregistre : la case suivante l’a, et le garde pendant et après l’écriture', async () => {
    named('Durée de A-2').focus();
    await person.key('Enter');
    await person.type('5');
    await person.key('Tab');
    expect(asked).toEqual([['durée', 't2', '5']]);
    expect([shown.busy, here()]).toEqual([true, 'Avancement de A-2 : 0 %. Changer']);
    await show({ busy: false, rows: change(2, { days: 5 }) });
    expect(here()).toBe('Avancement de A-2 : 0 %. Changer');
  });

  it('quand on choisit une personne au clavier', async () => {
    named('Responsable de A-2').focus();
    await person.key('Enter');
    await person.key('ArrowDown');
    await person.key('Enter');
    expect(asked).toEqual([['personne', 't2', 'Brune']]);
    expect([shown.busy, here()]).toEqual([true, 'Responsable de A-2 : Alix. Changer']);
    await show({ busy: false, rows: change(2, { person: 'Brune' }) });
    expect(here()).toBe('Responsable de A-2 : Brune. Changer');
  });

  it('quand la case n’est plus modifiable : le titre de sa ligne le reçoit', async () => {
    named('Durée de A-2').focus();
    await person.key('Enter');
    await person.type('5');
    await person.key('Enter');
    await show({ busy: false, rows: change(2, { fixed: true }) });
    expect(here()).toBe('Tâche 2 A-2');
  });

  it('une valeur relue pendant la saisie : l’ancienne, laissée telle quelle, n’est pas écrite', async () => {
    named('Fin de A-2').focus();
    await person.key('Enter');
    await show({ rows: change(2, { end: '2027-02-10' }) });
    await person.key('Enter');
    expect([asked, here()]).toEqual([[], 'Fin de A-2 : 10/02/2027. Changer']);
  });

  it('un clic ailleurs dans la page n’est pas suivi : le focus n’est pas repris', async () => {
    named('Durée de A-2').focus();
    await settle();
    await person.click(doc.body);
    await show({ busy: true });
    await show({ busy: false });
    expect(here()).toBe('la page');
  });
});

describe('la ligne change de place', () => {
  const correct = async (n: number) => {
    named(`Durée de A-${n} `).focus();
    await person.key('Enter');
    await person.type('5');
    await person.key('Enter');
  };

  it('plus haut ou plus bas : le focus la suit', async () => {
    await correct(2);
    await show({ busy: false, rows: [row(2, { days: 5 }), row(1), row(3)] });
    expect(here()).toBe('Durée de A-2 : 5 j. Changer');
    await show({ rows: [row(1), row(3), row(2)] });
    expect(here()).toBe('Durée de A-2 : 3 j. Changer');
  });

  it('elle quitte le tableau (filtre, chemin critique seulement) : la même colonne de la ligne qui prend sa place', async () => {
    await correct(2);
    await show({ busy: false, rows: [row(1), row(3), row(9, { phase: true })] });
    expect(here()).toBe('Durée de A-3 : 3 j. Changer');
    await show({ rows: [row(1), row(9, { phase: true })] });
    expect(here()).toBe('Durée de A-1 : 3 j. Changer');
  });

  it('elle sort de la partie dessinée d’un long planning : elle reste dessinée, avec le focus', async () => {
    const scroller = doc.createElement('div');
    scroller.setAttribute('class', 'wx-gantt');
    scroller.clientHeight = 360;
    const area = doc.createElement('div');
    area.appendChild(scroller);
    root.unmount();
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    root = createRoot(host as unknown as Element);
    chart.current = area;
    await show({ rows: Array.from({ length: 300 }, (_, i) => row(i + 1)) });
    const drawn = () => doc.body.querySelectorAll('tr[data-plan-row]').length;
    expect(drawn()).toBeLessThan(30);
    await correct(3);
    await show({ busy: false, rows: [...Array.from({ length: 200 }, (_, i) => row(i + 1000)), ...shown.rows] });
    expect(here()).toBe('Durée de A-3 : 3 j. Changer');
    expect(drawn()).toBeLessThan(30);
    // Le reste du tableau garde sa hauteur : lignes dessinées et vides font toujours 500 lignes.
    const empty = doc.body.querySelectorAll('tr.plan-table-spacer').map((tr) => Number.parseInt(String(tr.children[0]!.style.height), 10) / 36);
    expect(drawn() + empty.reduce((a, b) => a + b, 0)).toBe(500);
  });
});

describe('ligne d’ajout', () => {
  it('« Ajouter » disparaît une fois la tâche créée : le focus revient au champ', async () => {
    root.unmount();
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    root = createRoot(host as unknown as Element);
    root.render(createElement(PlanQuickAdd, { busy: false, typeLabel: 'Nouvelle ligne', onAdd: async () => true }));
    await settle();
    doc.body.querySelector('input')!.focus();
    await person.type('Vernis');
    await person.key('Tab');
    expect(here()).toBe('Ajouter');
    doc.body.querySelector('form')!.dispatchEvent(new PetitEvent('submit'));
    await settle();
    expect(here()).toBe(PLAN_ADD);
  });
});
