/** D-560 — coller plusieurs lignes : aucune ne disparaît sans être dite ; tout ou rien avec la vraie application ; « Annuler ». */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { PASTE_TITLES_MAX } from '../../src/core/domain/board-paste';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { addChildren, refusalReasons, titlesPaste, tooLongPaste, undoAdded } from '../../src/renderer/features/projects/tasks/add-titles';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

const paste = (text: string, value = '', from = value.length, to = from) => ({ currentTarget: { value, selectionStart: from, selectionEnd: to }, clipboardData: { getData: () => text } });
const rows = (n: number) => Array.from({ length: n }, (_, k) => `- Écran ${k + 1}`).join('\n');

describe('ce qui est lu d’un collage', () => {
  it('60 lignes : 60 titres ; au-delà de la limite, tout est refusé et le nombre est dit', () => {
    const read = titlesPaste(paste(rows(60)));
    expect(read && 'lines' in read ? [read.lines.length, read.lines[59]] : read).toEqual([60, 'Écran 60']);
    expect(titlesPaste(paste(rows(PASTE_TITLES_MAX)))).toHaveProperty('lines.length', PASTE_TITLES_MAX);
    expect(titlesPaste(paste(rows(PASTE_TITLES_MAX + 1)))).toEqual({ why: 'Le texte collé compte 201 lignes : 200 au plus à la fois.' });
    expect(titlesPaste(paste(rows(3)), 2)).toEqual({ why: 'Le texte collé compte 3 lignes : il reste de la place pour 2.' });
  });
  it('lignes vides ignorées ; puces, numéros et cases écrites retirés, jamais le titre', () => {
    expect(titlesPaste(paste('\r\n- A\r\n\r\n•\tB\r\n-\r\n1. C\r\n[ ] D\r\n- [x] E\r\n3) F\r\n2026. G\r\n-H\r\n=2+2\r\n'))).toEqual({ lines: ['A', 'B', 'C', 'D', 'E', 'F', '2026. G', '-H', '=2+2'] });
    expect(titlesPaste(paste('\n \n'))).toBeNull();
    expect(titlesPaste(paste('-\n-\n'))).toEqual({ why: 'Le texte collé ne contient aucun titre.' });
  });
  it('titre trop long : refusé, la ligne est dite ; une seule ligne trop longue pour le champ aussi', () => {
    expect(titlesPaste(paste(`A\n\n${'x'.repeat(612)}`))).toEqual({ why: 'La ligne 2 compte 612 signes : 500 au plus.' });
    expect(titlesPaste(paste('x'.repeat(612)))).toEqual({ why: 'Le texte compterait 612 signes : 500 au plus.' });
    expect(titlesPaste(paste('x'.repeat(500)))).toBeNull();
    expect(tooLongPaste(paste('x'.repeat(490), 'Relire le devis'))).toBe('Le texte compterait 505 signes : 500 au plus.');
    expect(tooLongPaste(paste('x'.repeat(490), 'Relire le devis', 0, 15))).toBeNull();
    expect(titlesPaste(paste('x\n'.repeat(60_000)))).toHaveProperty('why');
  });
  it('un texte déjà saisi n’est ni perdu, ni une raison de tout réunir en un titre', () => {
    expect(titlesPaste(paste('les cartons\nles clés', 'Rendre '))).toEqual({ lines: ['Rendre les cartons', 'les clés'] });
    expect(titlesPaste(paste('A\nB', 'à remplacer', 0, 11))).toEqual({ lines: ['A', 'B'] });
  });
});

describe('avec la vraie application', () => {
  let env: TestEnv;
  let app: BackendApp;
  let atomic: Atomic<CallFn>;
  let parent: Item;
  const titles = (n: number) => Array.from({ length: n }, (_, k) => `Écran ${k + 1}`);
  const children = async () => (await app.call('items.list', { projectId: parent.projectId })).filter((i) => i.parentId === parent.id);
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Collage' });
    const { id: projectId } = await app.call('projects.create', { name: 'Essai', methodKey: 'builtin.simple' });
    parent = await app.call('items.create', { projectId, typeKey: 'action', title: 'Écrans' });
    atomic = (await lotOf<CallFn>(app)) as never;
  });
  afterEach(() => env.cleanup());

  it('la limite entière en un seul lot, dans l’ordre ; « Annuler » retire tout sauf ce qui a changé ; deux fois : rien de plus', async () => {
    const made = await addChildren(atomic, parent, titles(PASTE_TITLES_MAX));
    expect((await children()).map((i) => i.title).sort()).toEqual(titles(PASTE_TITLES_MAX).sort());
    expect(made.map((i) => i.title)).toEqual(titles(PASTE_TITLES_MAX));
    await app.call('items.update', { id: made[3]!.id, rev: made[3]!.rev, title: 'Écran d’accueil' });
    expect(await undoAdded(atomic, made)).toEqual({ removed: PASTE_TITLES_MAX - 1, skipped: [{ ref: made[3]!.ref, why: 'a changé depuis' }] });
    expect((await children()).map((i) => i.title)).toEqual(['Écran d’accueil']);
    expect(await undoAdded(atomic, [made[0]!])).toEqual({ removed: 0, skipped: [{ ref: made[0]!.ref, why: 'est dans la corbeille' }] });
  });
  it('refus au milieu ou coupure : aucun sous-élément', async () => {
    let calls = 0;
    const refused = (await lotOf<CallFn>(app, { fail: (m) => m === 'items.create' && ++calls === 31 })) as never as Atomic<CallFn>;
    await expect(addChildren(refused, parent, titles(60))).rejects.toMatchObject({ message: 'Refus simulé.' });
    expect(await children()).toEqual([]);
    await expect(addChildren((await lotOf<CallFn>(app, { cut: true })) as never, parent, titles(60))).rejects.toBeTruthy();
    expect(await children()).toEqual([]);
    // Projet clôturé entre-temps : la raison du service, et rien d'écrit.
    app.requireSession().db.run("UPDATE projects SET status = 'closed' WHERE id = ?", parent.projectId);
    await expect(addChildren(atomic, parent, titles(2))).rejects.toMatchObject({ message: expect.stringContaining('clôturé') });
  });
  it('coller des cases : une par ligne dans la liste par défaut, toutes ou aucune au-delà de 200', async () => {
    const add = (lines: readonly string[]) =>
      atomic(async (call) => {
        for (const text of lines) await call('checklist.add', { itemId: parent.id, text });
      });
    await add(titles(60));
    const list = await app.call('checklist.list', { itemId: parent.id });
    expect([list.total, list.lists.length, list.lists[0]!.entries.at(-1)!.text]).toEqual([60, 1, 'Écran 60']);
    await expect(add(titles(141))).rejects.toMatchObject({ message: expect.stringContaining('200') });
    expect((await app.call('checklist.list', { itemId: parent.id })).total).toBe(60);
  });
});

it('raison d’un refus : le champ exigé avant la phrase générale', () => {
  expect(refusalReasons({ issues: [{ message: '« Lot » est obligatoire.' }], reasons: [], message: 'Certaines valeurs sont invalides.' })).toEqual(['« Lot » est obligatoire.']);
  expect(refusalReasons({ issues: [], reasons: [], message: 'Ce projet est clôturé.' })).toEqual(['Ce projet est clôturé.']);
});
