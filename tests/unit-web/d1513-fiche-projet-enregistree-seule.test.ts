/** UXE-16 (D-1513) — fiche projet : chaque champ s'enregistre quand on le quitte, sans rien écraser ni rien perdre. */
import { describe, expect, it, vi } from 'vitest';
import type { Project } from '../../src/core/contracts/entities';
import type { FieldDef } from '../../src/core/contracts/method';
import { ApiError } from '../../src/renderer/api/client';
import { SheetAutosave, sheetSaveState, type SheetPatch } from '../../src/renderer/features/projects/sheet-autosave';
import { sheetValues, type SheetValues } from '../../src/renderer/features/projects/sheet-rebase';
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
    now = { ...now, rev: now.rev + 1, name: (p.name ?? now.name).trim(), code: p.code === undefined ? now.code : p.code, description: p.description ?? now.description, fields: { ...now.fields, ...p.fields } } as Project;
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
