/** D-1498 : ce qui étonne dans une journée de chantier est dit dans sa fiche ; un incident suivi se reconnaît après un changement de titre. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { travaux_1_3_0 } from '../../src/core/methods/library/travaux-1.3.0';
import { DAY_TO_COME, LOW_ABOVE_HIGH, daysToNote, incidentFollower, incidentNote, incidentTitle, resolveSitelogConfig, sheetDoubts, siteDays } from '../../src/core/sitelog';

const def = travaux_1_3_0 as MethodDefinition;
const config = resolveSitelogConfig(def).config!;
const TODAY = '2027-01-10';
const item = (typeKey: string, ref: string, title: string, fields: FieldValues, deletedAt: string | null = null): Item => ({ id: ref, projectId: 'p1', typeKey, ref, title, state: null, fields, phase: null, rev: 1, deletedAt }) as unknown as Item;
const day = (ref: string, date: string | null, more: FieldValues = {}) => item(config.typeKey, ref, 'Journal', { [config.dateField]: date, ...more });

describe('fiche d’une journée', () => {
  const said = (fields: FieldValues, typeKey = config.typeKey) => sheetDoubts(def, typeKey, fields, TODAY);
  const heat = (low: unknown, high: unknown) => ({ [config.lowField!]: low, [config.highField!]: high }) as FieldValues;
  it('dit un jour à venir et des températures à l’envers', () => {
    expect(said({ [config.dateField]: '2027-01-20', ...heat(25, 2) })).toEqual([DAY_TO_COME, LOW_ABOVE_HIGH]);
    expect(said({ [config.dateField]: TODAY, ...heat(2, 2) })).toEqual([]);
    expect(said({ [config.dateField]: null, ...heat(null, 2) })).toEqual([]);
  });
  it('ne dit rien d’un autre élément, ni dans une méthode sans journal', () => {
    expect(said({ [config.dateField]: '2027-01-20' }, 'action')).toEqual([]);
    expect(sheetDoubts({ ...def, modules: {} }, config.typeKey, { [config.dateField]: '2027-01-20' }, TODAY)).toEqual([]);
  });
  it('une date à venir ne fait pas croire que le chantier est noté', () => {
    const days = siteDays(def, config, [day('J1', '2027-01-07'), day('J2', '2027-02-20')]);
    expect(daysToNote(days, TODAY, () => true)).toEqual(['2027-01-08', '2027-01-09']);
    expect(daysToNote(siteDays(def, config, [day('J2', '2027-02-20')]), TODAY, () => true)).toEqual([]);
  });
});

describe('incident suivi', () => {
  const d = { date: '2027-01-07', ref: 'J1' };
  const note = incidentNote(d, 'Fuite au sous-sol');
  const follow = (...items: Item[]) => incidentFollower(items, 'action', 'description')(d, 'Fuite au sous-sol')?.id;
  it('reconnu par la phrase de sa description, même renommé ou complété', () => {
    expect(note).toBe('Incident noté dans le journal de chantier le 07/01/2027 (J1) : Fuite au sous-sol');
    expect(follow(item('action', 'A1', 'Réparer la fuite', { description: `${note}\nPlombier prévenu` }))).toBe('A1');
    expect(follow(item('action', 'A1', 'Réparer la fuite', { description: `${note}. Plombier prévenu` }))).toBe('A1');
    // Phrase écrite par la 0.10.12, sans la référence de la journée.
    expect(follow(item('action', 'A1', 'Réparer la fuite', { description: note.replace(' (J1)', '') }))).toBe('A1');
  });
  it('sinon par le titre proposé', () => {
    expect(follow(item('action', 'A1', incidentTitle(d, 'Fuite au sous-sol'), {}))).toBe('A1');
    expect(incidentFollower([item('action', 'A1', incidentTitle(d, 'Fuite'), {})], 'action', undefined)(d, 'Fuite')?.id).toBe('A1');
  });
  it('ni un autre incident, ni un autre jour, ni un élément supprimé ou d’un autre type', () => {
    expect(follow(item('action', 'A1', 'x', { description: incidentNote(d, 'Fuite') }))).toBeUndefined();
    expect(follow(item('action', 'A1', 'x', { description: incidentNote({ date: '2027-01-08', ref: 'J2' }, 'Fuite au sous-sol') }))).toBeUndefined();
    expect(follow(item('action', 'A1', 'x', { description: note }, '2027-01-09T00:00:00.000Z'), item('risque', 'R1', 'x', { description: note }))).toBeUndefined();
  });
  it('encore après une date de journée corrigée ; deux journées sans date restent séparées', () => {
    const action = item('action', 'A1', 'Réparer la fuite', { description: note });
    expect(incidentFollower([action], 'action', 'description')({ date: '2027-01-08', ref: 'J1' }, 'Fuite au sous-sol')?.id).toBe('A1');
    const undated = item('action', 'A2', 'Réparer', { description: incidentNote({ date: null, ref: 'J8' }, 'Fuite') });
    const of = incidentFollower([undated], 'action', 'description');
    expect([of({ date: null, ref: 'J8' }, 'Fuite')?.id, of({ date: null, ref: 'J9' }, 'Fuite')?.id]).toEqual(['A2', undefined]);
  });
  it('deux incidents du même jour qui commencent pareil : chacun le sien', () => {
    const both = { ...d, incidents: ['Fuite', 'Fuite au sous-sol'] };
    const of = incidentFollower([item('action', 'A1', 'x', { description: note })], 'action', 'description');
    expect([of(both, 'Fuite')?.id, of(both, 'Fuite au sous-sol')?.id]).toEqual([undefined, 'A1']);
  });
});
