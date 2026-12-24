/** Dupliquer un projet : noms laissés vides (`project-copy-people.ts`). Liste de personnes, et refus d'une autre raison (jamais avalé). */
import { describe, expect, it } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import { createWithPeople, writeCaseDetails, type PersonLeftOut } from '../../src/renderer/features/projects/project-copy/project-copy-people';

const defs = [{ key: 'equipe', label: 'Équipe', type: 'people' }, { key: 'note', label: 'Note', type: 'text' }] as FieldDef[];
const refusal = (path: string) => Object.assign(new Error('Refusé.'), { code: 'VALIDATION', details: [{ path, message: 'Refusé.' }] });
const people = { people: [{ id: '1', name: 'Hélène Petit', aliases: [], me: false }], distinct: [] };

describe('noms laissés vides', () => {
  it('plusieurs personnes : seul le nom voisin est retiré, les autres valeurs suivent', async () => {
    const written: unknown[] = [];
    const left: PersonLeftOut[] = [];
    const call = async (method: string, params: unknown) => {
      if (method === 'people.list') return people;
      written.push((params as { fields: unknown }).fields);
      if (written.length === 1) throw refusal('fields.equipe');
      return { id: 'n' };
    };
    await createWithPeople(call, 'items.create', { fields: { equipe: ['Nadia Roux', 'Helene Petit'], note: 'x' } }, defs, 'Recenser', left);
    expect(written[1]).toEqual({ equipe: ['Nadia Roux'], note: 'x' });
    expect(left).toEqual([{ name: 'Helene Petit', on: 'Recenser' }]);
  });
  it('refus d’une autre raison : relancé tel quel, rien n’est compté', async () => {
    const left: PersonLeftOut[] = [];
    const failing = (path: string) => async (method: string) => {
      if (method === 'people.list') return people;
      throw refusal(path);
    };
    await expect(createWithPeople(failing('fields.note'), 'items.create', { fields: { note: 'x' } }, defs, 'A', left)).rejects.toThrow('Refusé.');
    await expect(createWithPeople(failing('fields.equipe'), 'items.create', { fields: { equipe: ['Nadia Roux'] } }, defs, 'A', left)).rejects.toThrow('Refusé.');
    await expect(writeCaseDetails(failing('dueOn'), 'c', { assignee: 'Nadia Roux', dueOn: '2026-01-01' }, 'A', left)).rejects.toThrow('Refusé.');
    expect(left).toEqual([]);
  });
});
