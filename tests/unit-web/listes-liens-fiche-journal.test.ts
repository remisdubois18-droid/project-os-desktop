/** Champ « lien vers un élément » hors des listes : la fiche changée ailleurs, le Journal et le changement de version nomment l'élément, jamais « élément lié » des deux côtés. */
import { describe, expect, it } from 'vitest';
import type { AuditEvent } from '../../src/core/contracts/api/backup';
import type { Item } from '../../src/core/contracts/entities';
import { itemNames } from '../../src/core/domain/fields';
import { agile_1_4_0 as agile } from '../../src/core/methods/library/agile-1.4.0';
import { ApiError } from '../../src/renderer/api/client';
import { changesLink, changeValue } from '../../src/renderer/features/history/journal-labels';
import { ItemAutosave } from '../../src/renderer/features/projects/item-autosave';
import { conflictLine } from '../../src/renderer/features/projects/item-merge';
import { lostNotice } from '../../src/renderer/features/projects/item-save-text';
import { lossWords } from '../../src/renderer/features/projects/MigrationPanel';

const type = agile.objectTypes.find((t) => t.key === 'histoire')!;
const all = [{ id: 'id-a', ref: 'IT-1', title: 'Première' }, { id: 'id-b', ref: 'IT-2', title: 'Deuxième' }, { id: 'id-c', ref: 'IT-3', title: 'Troisième' }];
const story = (rev: number, iteration: string) => ({ id: 'h', ref: 'H-1', typeKey: 'histoire', title: 'Histoire', state: null, phase: null, rev, deletedAt: null, fields: { iteration } }) as unknown as Item;

describe('fiche', () => {
  it('conflit sur un lien : les deux choix se distinguent, et suivent les éléments relus', () => {
    let known = itemNames(all.slice(0, 2));
    const engine = new ItemAutosave({ update: () => new Promise(() => undefined), read: async () => story(2, 'id-c'), typeOf: () => type, phaseLabel: () => '', names: () => known });
    engine.receive(story(1, 'id-a'));
    engine.edit('fields.iteration', 'id-b', 'leave');
    engine.receive(story(2, 'id-c'));
    const line = () => engine.snapshot().conflicts.map(conflictLine);
    expect(line()).toEqual(['Itération : version à jour « élément introuvable », votre saisie « IT-2 — Deuxième »']);
    known = itemNames(all);
    engine.namesChanged();
    expect(line()).toEqual(['Itération : version à jour « IT-3 — Troisième », votre saisie « IT-2 — Deuxième »']);
  });
  it('saisie perdue : le lien à ressaisir est nommé', () => {
    const lost = [{ key: 'fields.iteration', label: 'Itération', value: 'id-b' }];
    expect(lostNotice({ title: 'Histoire', ref: 'H-1' }, type, lost, new ApiError('VALIDATION', 'Refusé.'), () => '', itemNames(all)).lines).toEqual(['Itération : « IT-2 — Deuxième »', 'Refusé.']);
  });
});

describe('Journal', () => {
  const ev = (field: string) => ({ projectId: 'p', entityKind: 'item', itemTypeKey: 'histoire', changes: [{ field, before: 'id-a', after: 'id-b' }] }) as unknown as AuditEvent;
  const method = { definition: agile };
  it('avant et après : la référence et le titre de chaque élément', () => {
    const e = ev('fields.iteration');
    expect(changesLink(e, method)).toBe(true);
    expect([changeValue(e, 'fields.iteration', 'id-a', method, itemNames(all)), changeValue(e, 'fields.iteration', 'id-b', method, itemNames(all))]).toEqual(['IT-1 — Première', 'IT-2 — Deuxième']);
  });
  it('un autre champ, ou une méthode inconnue : aucun élément à lire', () => {
    expect([changesLink(ev('title'), method), changesLink(ev('fields.iteration'), null)]).toEqual([false, false]);
  });
});

it('changement de version : le lien retiré est nommé', () => {
  expect(lossWords({ itemId: 'h', ref: `${type.refPrefix}-1`, field: 'iteration', value: 'id-a' }, agile, [], itemNames(all))).toBe(`${type.refPrefix}-1 — Itération : IT-1 — Première`);
});
