/** UXE-16 (D-1513) — fiche projet : chaque champ s'enregistre quand on le quitte, sans rien écraser ni rien perdre. */
import { describe, expect, it, vi } from 'vitest';
import type { Project } from '../../src/core/contracts/entities';
import type { FieldDef } from '../../src/core/contracts/method';
import { ApiError } from '../../src/renderer/api/client';
import { SheetAutosave, sheetSaveState, type SheetPatch } from '../../src/renderer/features/projects/sheet-autosave';
import { rebaseSheet, sheetValues, type SheetValues } from '../../src/renderer/features/projects/sheet-rebase';
import { saveButton } from '../../src/renderer/shell/shortcuts';

const project = (over: Partial<Project> = {}): Project => ({ id: 'p1', rev: 3, name: 'Site', code: 'SIT', description: 'Avant', fields: { objectif: 'Ouvrir', budget: 10 }, ...over }) as Project;
const defs = [{ key: 'objectif', label: 'Objectif', type: 'text' }, { key: 'budget', label: 'Budget', type: 'number' }] as FieldDef[];
const open = () => null;

function setup(send: (p: SheetPatch) => Promise<Project>) {
  const engine = new SheetAutosave(project(), () => defs, send, () => {}, () => new Date(2027, 0, 4, 14, 32));
  return { engine, commit: (v: SheetValues, gate: () => string | null = open, asked = false) => engine.commit(() => v, gate, asked) };
}
/** Service d'essai : applique ce qu'il reçoit, espaces du nom retirés. */
const service = () => {
  let now = project();
  return vi.fn(async (p: SheetPatch) => {
    if (p.rev !== now.rev) throw new ApiError('CONFLICT', 'La fiche a changé ailleurs.');
    const next = { ...now, name: (p.name ?? now.name).trim(), code: p.code === undefined ? now.code : p.code, description: p.description ?? now.description, fields: { ...now.fields, ...p.fields } } as Project;
    if (JSON.stringify(sheetValues(next)) !== JSON.stringify(sheetValues(now))) now = { ...next, rev: now.rev + 1 }; // rien de changé : même version, comme le vrai service
    return now;
  });
};

describe('fiche projet enregistrée toute seule', () => {
  it('n’envoie que ce qui a changé, puis dit l’heure', async () => {
    const send = service();
    const { engine, commit } = setup(send);
    const base = sheetValues(project());
    expect(sheetSaveState(engine.snapshot(), false).text).toBe('Chaque champ s’enregistre quand vous le quittez.');
    expect(await commit({ ...base, fields: { ...base.fields, budget: 12 } })).toBe(true);
    expect(send).toHaveBeenCalledWith({ id: 'p1', rev: 3, fields: { budget: 12 } });
    expect(sheetSaveState(engine.snapshot(), false)).toEqual({ kind: 'saved', text: 'Enregistré à 14 h 32' });
    expect(await commit({ ...base, fields: { ...base.fields, budget: 12 } })).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('deux champs quittés coup sur coup : l’un après l’autre, sur la version rendue par le premier', async () => {
    const send = service();
    const { commit } = setup(send);
    const base = sheetValues(project());
    const one = { ...base, name: 'Site neuf ' };
    const two = { ...one, description: 'Après' };
    expect(await Promise.all([commit(one), commit(two)])).toEqual([true, true]);
    expect(send.mock.calls.map(([p]) => p)).toEqual([{ id: 'p1', rev: 3, name: 'Site neuf ' }, { id: 'p1', rev: 4, description: 'Après' }]);
  });
  it('une saisie empêchée ne part pas et le dit', async () => {
    const send = service();
    const { engine, commit } = setup(send);
    expect(await commit({ ...sheetValues(project()), name: '' }, () => '« Nom du projet », à corriger.')).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(sheetSaveState(engine.snapshot(), true)).toEqual({ kind: 'blocked', text: 'Non enregistré : « Nom du projet », à corriger.' });
    expect(await commit(sheetValues(project()))).toBe(true);
    expect(engine.snapshot().held).toBeNull();
  });
  it('une saisie refusée n’est pas renvoyée en boucle ; « Réessayer » la renvoie', async () => {
    const send = vi.fn(async (): Promise<Project> => {
      throw new ApiError('VALIDATION', 'Ce code est déjà pris.');
    });
    const { engine, commit } = setup(send);
    const typed = { ...sheetValues(project()), code: 'AUT' };
    expect(await commit(typed)).toBe(false);
    expect(await commit(typed)).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
    expect(sheetSaveState(engine.snapshot(), true)).toEqual({ kind: 'failed', text: 'Non enregistré : Ce code est déjà pris.' });
    await commit(typed, open, true);
    expect(send).toHaveBeenCalledTimes(2);
  });
  it('rien de changé une fois la saisie rangée : un seul envoi, et plus rien à enregistrer', async () => {
    const send = service();
    const { engine, commit } = setup(send);
    const typed = { ...sheetValues(project()), name: 'Site ' };
    expect(await commit(typed)).toBe(true);
    expect(engine.keys(typed)).toEqual([]);
    expect(await commit(typed)).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(engine.snapshot().undo).toBeNull();
    expect(engine.keys({ ...typed, name: 'Site neuf' })).toEqual(['name']);
  });
  it('le projet change ailleurs pendant un envoi refusé : la saisie n’est pas perdue', async () => {
    let refuse: (e: Error) => void = () => {};
    const { engine, commit } = setup(() => new Promise((_, no) => (refuse = no)));
    const base = sheetValues(project());
    const typed = { ...base, description: 'Après' };
    const sent = commit(typed);
    const elsewhere = project({ rev: 4, code: 'SIX' });
    expect(engine.learn(elsewhere).rev).toBe(3); // attend la réponse
    refuse(new ApiError('CONFLICT', 'La fiche a changé ailleurs.'));
    expect(await sent).toBe(false);
    const now = engine.learn(elsewhere);
    const r = rebaseSheet(typed, base, sheetValues(now), engine.doneSince(3));
    expect(r).toEqual({ values: { ...typed, code: 'SIX' }, clash: [] });
    expect(engine.keys(r.values)).toEqual(['description']);
  });
  it('frappe reprise pendant l’envoi : gardée, sans « Modifié ailleurs » contre soi-même', async () => {
    const { engine, commit } = setup(service());
    const base = sheetValues(project());
    await commit({ ...base, name: 'Site neuf' });
    const done = engine.doneSince(3);
    const now = sheetValues(engine.snapshot().known);
    expect(rebaseSheet({ ...base, name: 'Site neuf et grand' }, base, now, done)).toEqual({ values: { ...now, name: 'Site neuf et grand' }, clash: [] });
    expect(rebaseSheet(base, base, now, done).values.name).toBe('Site'); // revenue à la valeur d'avant : c'est une frappe
    expect(engine.doneSince(4)).toBeNull();
    expect(rebaseSheet({ ...base, name: 'Le mien' }, base, { ...now, name: 'Le sien' }, done).clash).toEqual(['name']);
  });
  it('champ où l’on écrit encore : l’espace au bout reste, sans nouvel envoi', async () => {
    const { engine, commit } = setup(service());
    const base = sheetValues(project());
    const typed = { ...base, name: 'Voir le ' };
    await commit(typed);
    const now = sheetValues(engine.snapshot().known);
    expect(rebaseSheet(typed, base, now, engine.doneSince(3), 'name').values.name).toBe('Voir le ');
    expect(rebaseSheet(typed, base, now, engine.doneSince(3)).values.name).toBe('Voir le');
    expect(engine.keys(typed)).toEqual([]);
  });
  it('retour en arrière : la valeur d’avant, sauf si elle a changé ailleurs depuis', async () => {
    const { engine, commit } = setup(service());
    const base = sheetValues(project());
    await commit({ ...base, description: 'Après' });
    const now = sheetValues(engine.snapshot().known);
    expect(engine.undone(now)).toEqual(base);
    engine.learn({ ...engine.snapshot().known, rev: 9, description: 'Un autre texte' } as Project);
    expect(engine.undone({ ...now, description: 'Un autre texte' })?.description).toBe('Un autre texte');
  });
  it('Ctrl + S dans une fiche qui s’enregistre seule : rien à cliquer', () => {
    const form = { tagName: 'FORM', parentElement: null, elements: [], querySelectorAll: () => [], matches: (s: string) => s === '[data-autosave]' };
    const field = { tagName: 'INPUT', parentElement: form, querySelectorAll: () => [], matches: () => false };
    const root = { querySelectorAll: () => [], querySelector: () => form, contains: () => true };
    expect(saveButton(field as never, root as never)).toBe('auto');
    expect(saveButton(null, root as never)).toBe('auto');
  });
});
