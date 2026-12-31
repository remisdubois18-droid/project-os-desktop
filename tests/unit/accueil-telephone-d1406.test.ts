/** D-1406 : la liste d'accueil à emporter, ce qui en revient, et ce qui changera dans le projet. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { arrivalFields, doorSheet, guestFigures, guestsOverview, newcomerFields, parseDoorFile, planArrivals, resolveGuestsConfig, withRecommendedGuests } from '../../src/core/guests';
import { simpleMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = withRecommendedGuests({ ...simpleMethod, key: 'test.evenement', version: '1.0.0' });
const config = resolveGuestsConfig(def).config!.guests!;
const PRESENT = config.presentField!;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const mark = (n: number) => n.toString(16).padStart(32, '0');
const g = (n: number, nom: string, state = 'a_inviter', more: FieldValues = {}) => ({ id: id(n), projectId: 'p1', typeKey: 'invite', ref: `INV-${n}`, title: 'Invitation', state, fields: { nom, ...more }, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
const list = (...items: Item[]) => guestsOverview(def, config, items);
const file = (over: object = {}) => ({ format: 'project-os/accueil', version: 1, projectId: id(99), arrived: [], added: [], ...over });
const read = (over: object = {}) => parseDoorFile(JSON.stringify(file(over)));
const plan = (o: ReturnType<typeof list>, over: object, before: string[] = []) => planArrivals(def, config, o, read(over)!, new Set(before));

describe('la liste à emporter', () => {
  it('les personnes attendues d’abord, sans adresse de courriel ; ce que chacun avait répondu est dit', () => {
    const sheet = doorSheet(def, config, list(g(1, 'Alix', 'a_inviter', { courriel: 'alix@exemple.test' }), g(2, 'Zoé', 'vient', { accompagnants: 2, organisation: 'Atelier' }), g(3, 'Bo', 'ne_vient_pas', { [PRESENT]: true })), { id: 'p1', name: 'Fête' });
    expect(sheet.guests.map((x) => [x.name, x.expected, x.present, x.companions, x.note])).toEqual([
      ['Bo', true, true, 0, 'Avait dit ne pas venir'],
      ['Zoé', true, false, 2, null],
      ['Alix', false, false, 0, 'Invitation pas encore envoyée'],
    ]);
    expect(JSON.stringify(sheet)).not.toContain('exemple.test');
    expect(sheet.asks).toEqual({ companions: true, organisation: true, add: true });
  });
  it('un champ obligatoire de plus : la page ne propose pas d’ajouter une personne', () => {
    const strict = { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'invite' ? { ...t, fields: t.fields.map((f) => (f.key === 'organisation' ? { ...f, required: true } : f)) } : t)) } as MethodDefinition;
    expect(doorSheet(strict, config, list(), { id: 'p1', name: 'Fête' }).asks.add).toBe(false);
    expect(planArrivals(strict, config, list(), read({ added: [{ id: mark(1), name: 'Eli', organisation: '', companions: 0 }] })!, new Set()).problems).toHaveLength(1);
  });
});

describe('le fichier rapporté', () => {
  it('une forme stricte : clé inconnue, doublon, nombre hors bornes ou texte caché ne passent pas', () => {
    expect(read({ arrived: [{ id: id(1), companions: 2 }] })).not.toBeNull();
    for (const bad of [{ version: 2 }, { plus: 1 }, { arrived: [{ id: id(1), companions: -1 }] }, { arrived: [{ id: id(1), companions: 1.5 }] }, { arrived: [{ id: id(1), companions: 0 }, { id: id(1), companions: 0 }] }, { added: [{ id: mark(1), name: '  ', organisation: '', companions: 0 }] }, { arrived: [{ id: '../x', companions: 0 }] }]) expect(read(bad), JSON.stringify(bad)).toBeNull();
    expect(parseDoorFile('[]')).toBeNull();
    expect(parseDoorFile('{"__proto__":{},')).toBeNull();
    expect(read({ added: [{ id: mark(1), name: ' Eli\u202e \n Roux ', organisation: '', companions: 0 }] })!.added[0]!.name).toBe('Eli Roux');
  });
});

describe('ce qui changera', () => {
  it('arrivées, accompagnants comptés à la porte, invités partis du projet', () => {
    const p = plan(list(g(1, 'Alix', 'vient', { accompagnants: 3 }), g(2, 'Bo', 'vient', { [PRESENT]: true })), { arrived: [{ id: id(1), companions: 2 }, { id: id(2), companions: 0 }, { id: id(7), companions: 0 }] });
    expect(p.arrived.map((a) => [a.name, a.already, a.companions, a.was])).toEqual([['Alix', false, 2, 3], ['Bo', true, 0, 0]]);
    expect(p.gone).toBe(1);
    expect(arrivalFields(config, p.arrived[0]!, true)).toEqual({ [PRESENT]: true, accompagnants: 2 });
    expect(arrivalFields(config, p.arrived[0]!, false)).toEqual({ [PRESENT]: true });
    expect(arrivalFields(config, p.arrived[1]!, true)).toBeNull();
  });
  it('une personne ajoutée à la porte mais déjà invitée : son arrivée est notée ; un homonyme n’est pas deviné', () => {
    const o = list(g(1, 'Alix Martin', 'a_inviter', { organisation: 'Atelier' }), g(2, 'Bo Roux'), g(3, 'Bo Roux'));
    const p = plan(o, { added: [{ id: mark(1), name: 'alix martin', organisation: '', companions: 1 }, { id: mark(2), name: 'Bo Roux', organisation: '', companions: 0 }, { id: mark(3), name: 'Alix Martin', organisation: 'Autre maison', companions: 0 }] });
    expect(p.arrived.map((a) => [a.guestId, a.companions])).toEqual([[id(1), 1]]);
    expect(p.added.map((a) => a.id)).toEqual([mark(2), mark(3)]);
  });
  it('deux personnes du même nom à la porte : la première est l’invité, la seconde est montrée à part', () => {
    const p = plan(list(g(1, 'Alix Martin', 'vient', { accompagnants: 2 })), { arrived: [{ id: id(1) }], added: [{ id: mark(1), name: 'Alix Martin', organisation: '', companions: 4 }, { id: mark(2), name: 'Eli', organisation: '', companions: 0 }] });
    expect(p.arrived).toMatchObject([{ guestId: id(1), companions: 2, was: 2 }]);
    expect(p.added.map((a) => [a.id, a.twin])).toEqual([[mark(1), true], [mark(2), false]]);
  });
  it('le même fichier repris n’ajoute pas deux fois une personne', () => {
    const p = plan(list(), { added: [{ id: mark(1), name: 'Eli', organisation: 'Asso', companions: 2 }] }, [mark(1)]);
    expect([p.added, p.known]).toEqual([[], 1]);
    expect(newcomerFields(def, config, { id: mark(1), name: 'Eli', organisation: 'Asso', companions: 2 })).toEqual({ nom: 'Eli', organisation: 'Asso', accompagnants: 2, [PRESENT]: true });
  });
});

describe('des personnes, pas des invitations', () => {
  it('l’accueil compte les accompagnants ; une personne arrivée n’est plus à inviter ni à relancer', () => {
    const o = list(g(1, 'Alix', 'vient', { accompagnants: 3, [PRESENT]: true }), g(2, 'Bo', 'vient', { accompagnants: 1 }), g(3, 'Cam', 'a_inviter', { [PRESENT]: true }), g(4, 'Dany', 'invitation_envoyee', { [PRESENT]: true }));
    expect([o.counts.arrived, o.counts.atDoor, o.counts.expected]).toEqual([6, 8, 6]);
    expect([o.counts.toInvite, o.counts.waiting]).toEqual([0, 0]);
    expect(guestFigures(o).at(-1)).toEqual({ key: 'arrived', label: 'Personnes arrivées', value: 6 });
  });
});
