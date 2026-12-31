/** D-1110 à D-1112 : grille du programme par salle, croisements, invités lus, comptés et invités, rappels sans nom, réglage du Studio. Aujourd'hui : 28/12/2026. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import {
  clashText,
  declinedStateOf,
  expectedAt,
  GUEST_TITLE,
  guestFields,
  guestsDeadlines,
  guestsOverview,
  inOrder,
  invitationDraft,
  invitedFields,
  NO_ROOM,
  planGuests,
  programmeOverview,
  readGuestLines,
  resolveGuestsConfig,
  toInvite,
  validateGuestsConfig,
  withRecommendedGuests,
} from '../../src/core/guests';
import { guestNameKey } from '../../src/core/guests/config';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { simpleMethod } from '../../src/core/methods/builtin';

const TODAY = '2026-12-28';
const DAY = '2027-01-15';
const def: MethodDefinition = withRecommendedGuests({ ...simpleMethod, key: 'test.evenement', version: '1.0.0' });
const { programme, guests } = resolveGuestsConfig(def).config!;
const item = (typeKey: string, ref: string, fields: FieldValues, state: string, extra: Partial<Item> = {}): Item => ({ id: ref, projectId: 'p1', typeKey, ref, title: `Titre ${ref}`, state, fields, phase: null, rev: 1, deletedAt: null, ...extra }) as unknown as Item;
const m = (ref: string, horaire: string | null, lieu: string | null, more: FieldValues = {}, state = 'confirme') => item('temps_fort', ref, { date_temps: DAY, horaire, lieu, ...more }, state);
const g = (ref: string, nom: string, state = 'a_inviter', more: FieldValues = {}) => item('invite', ref, { nom, ...more }, state);
const grid = (...items: Item[]) => programmeOverview(def, programme!, items);
const list = (...items: Item[]) => guestsOverview(def, guests!, items);

describe('programme par salle', () => {
  it('une colonne par salle, une ligne par heure ; un temps long tient plusieurs lignes', () => {
    const [day] = grid(m('T1', '9 h – 12 h', 'Salle 1'), m('T2', '9h-10h', 'Salle 2'), m('T3', '10 h – 12 h', 'salle 2')).days;
    expect(day!.rooms).toEqual(['Salle 1', 'Salle 2']);
    expect(day!.times).toEqual([540, 600]);
    expect(day!.cells.map((c) => [c.room, c.row, c.rows, c.moments.map((x) => x.ref)])).toEqual([
      ['Salle 1', 0, 2, ['T1']],
      ['Salle 2', 0, 1, ['T2']],
      ['Salle 2', 1, 1, ['T3']],
    ]);
  });
  it('chaque ligne de chaque salle est tenue une fois au plus', () => {
    const o = grid(m('T1', '9 h – 11 h', 'A'), m('T2', '10 h – 12 h', 'A'), m('T3', '11 h 30', 'A'), m('T4', '14 h', 'A'), m('T5', '9 h 30 – 15 h', 'B'));
    const day = o.days[0]!;
    for (const room of day.rooms) {
      const rows = day.cells.filter((c) => c.room === room).flatMap((c) => Array.from({ length: c.rows }, (_x, i) => c.row + i));
      expect(new Set(rows).size).toBe(rows.length);
      expect(Math.max(...rows)).toBeLessThan(day.times.length);
    }
    expect(day.cells.flatMap((c) => c.moments.map((x) => x.ref)).sort()).toEqual(['T1', 'T2', 'T3', 'T4', 'T5']);
  });
  it('dit la salle ou la personne prise deux fois ; des temps qui se suivent ne se croisent pas', () => {
    const o = grid(m('T1', '9 h – 10 h', 'A', { anime_par: 'Alix' }), m('T2', '9 h 30 – 11 h', 'a', { anime_par: 'Bo' }), m('T3', '10 h – 11 h', 'B', { anime_par: 'alix' }), m('T4', '9 h 30 – 10 h', 'C', { anime_par: 'Alix' }));
    const said = Object.fromEntries(o.moments.map((x) => [x.ref, clashText(x)]));
    expect(said).toEqual({ T1: 'En même temps : même salle que T2 ; même personne que T4', T2: 'En même temps : même salle que T1', T3: null, T4: 'En même temps : même personne que T1' });
    expect(o.clashes).toBe(2);
  });
  it('sans salle, sans heure lisible, sans date, annulé ou à la corbeille : rangé à part ou absent, jamais deviné', () => {
    const o = grid(m('T1', '9 h', null), m('T2', 'en soirée', 'A'), m('T3', '9 h', 'A', { date_temps: null }), m('T4', '9 h', 'A', {}, 'annule'), { ...m('T5', '9 h', 'A'), deletedAt: 'x' });
    expect(o.moments.map((x) => x.ref)).toEqual(['T1', 'T2', 'T3']);
    expect(o.days[0]).toMatchObject({ rooms: [NO_ROOM], times: [540] });
    expect([o.days[0]!.untimed, o.undated].map((l) => l.map((x) => x.ref))).toEqual([['T2'], ['T3']]);
    expect(inOrder(o).map((x) => x.ref)).toEqual(['T1', 'T2', 'T3']);
  });
});

describe('invités', () => {
  it('se comptent avec leurs accompagnants, en tout et à un temps du programme', () => {
    const o = list(g('I1', 'Alix', 'vient', { accompagnants: 2, temps_forts: ['T1'] }), g('I2', 'Bo', 'vient'), g('I3', 'Cam', 'invitation_envoyee'), g('I4', 'Dany', 'ne_vient_pas'), g('I5', 'Eli'));
    expect(o.counts).toEqual({ guests: 5, toInvite: 1, waiting: 1, coming: 2, declined: 1, expected: 4, arrived: 0, atDoor: 4 });
    expect([expectedAt(o, 'T1'), expectedAt(o, 'T2')]).toEqual([4, 1]);
    // Qui a dit non n'est plus dérangé.
    expect(toInvite(o, 'T2').map((x) => x.id)).toEqual(['I2', 'I3', 'I5']);
  });
  it('une liste collée se lit, l’adresse n’importe où ; une ligne sans nom est dite', () => {
    const { lines, unnamed } = readGuestLines('Alix Martin ; Atelier du Lac ; alix@exemple.test\n- Bo Lambert <bo@exemple.test>\nCam Petit\tMaison verte\n\nseule@exemple.test');
    expect(lines).toEqual([
      { name: 'Alix Martin', organisation: 'Atelier du Lac', email: 'alix@exemple.test' },
      { name: 'Bo Lambert', organisation: null, email: 'bo@exemple.test' },
      { name: 'Cam Petit', organisation: 'Maison verte', email: null },
    ]);
    expect(unnamed).toEqual(['seule@exemple.test']);
  });
  it('une personne déjà là n’entre pas deux fois ; une adresse commune à deux noms fait deux invités', () => {
    const o = list(g('I1', 'Alix Martin', 'vient', { courriel: 'accueil@exemple.test' }));
    const plan = planGuests(o, readGuestLines('alix martin\nBo Lambert ; ; accueil@exemple.test\nBo Lambert\nAlix Martin ; Atelier ; ACCUEIL@exemple.test').lines);
    expect(plan.create.map((l) => l.name)).toEqual(['Bo Lambert']);
    expect(plan.known.map((l) => l.name)).toEqual(['alix martin', 'Bo Lambert', 'Alix Martin']);
  });
  it('le nom reste dans son champ : ni le titre ni les rappels ne le portent', () => {
    expect(GUEST_TITLE).toBe('Invitation');
    expect(guestFields(def, guests!, { name: 'Alix', organisation: null, email: null }, ['T1'])).toEqual({ nom: 'Alix', temps_forts: ['T1'] });
    const at = (date_temps: string, ...more: Item[]) => guestsDeadlines(def, [m('T1', '9 h', 'A', { date_temps }), ...more], TODAY, null).map((d) => d.title);
    const all = [g('I1', 'Alix'), g('I2', 'Bo', 'invitation_envoyee')];
    expect(at('2027-01-05', ...all)).toEqual(['Invitations à envoyer : 1', 'Réponses d’invités attendues : 1']);
    expect(at('2027-01-20', ...all)).toEqual(['Invitations à envoyer : 1']);
    expect(at('2027-03-01', ...all)).toEqual([]);
    expect(at('2026-12-01', ...all)).toEqual([]);
  });
  it('l’invitation annonce les temps confirmés seulement, et ne nomme personne', () => {
    const o = grid(m('T1', '9 h – 10 h', 'A'), m('T2', '11 h', 'B', {}, 'propose'));
    const all = invitationDraft('Portes ouvertes', null, inOrder(o));
    expect(all.subject).toBe('Invitation : Portes ouvertes');
    expect(all.body).toContain('- Titre T1 : le 15/01/2027, 9 h – 10 h (A)');
    expect(all.body).not.toContain('T2');
    expect(invitationDraft('Portes ouvertes', o.moments[0]!, inOrder(o)).body).toContain('Quand : le 15/01/2027, 9 h – 10 h\nOù : A');
    expect(invitedFields(guests!, TODAY, 'a@exemple.test')).toEqual({ courriel: 'a@exemple.test', invitation_le: TODAY });
  });
});

describe('réglage', () => {
  it('l’exemple est valable, et n’ajoute rien à une méthode déjà réglée', () => {
    expect(validateMethodDefinition(def).issues).toEqual([]);
    expect(withRecommendedGuests(def)).toBe(def);
    expect(declinedStateOf(def, guests!)).toBe('ne_vient_pas');
  });
  it('sur la méthode « Événement » d’avant, l’exemple reprend les temps forts sans toucher à leurs champs', () => {
    const old = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.evenement' && e.definition.version === '1.0.0')!.definition;
    const next = withRecommendedGuests(old);
    expect(validateMethodDefinition(next).issues).toEqual([]);
    expect(next.objectTypes.find((t) => t.key === 'temps_fort')).toEqual(old.objectTypes.find((t) => t.key === 'temps_fort'));
    expect(resolveGuestsConfig(next).config!.programme!.typeKey).toBe('temps_fort');
  });
  it('un champ ou un statut inconnu est dit', () => {
    const issues = (block: unknown) => validateGuestsConfig(block, def).issues.length;
    expect(issues({ programme, guests })).toBe(0);
    expect(issues({ programme: { ...programme, dateField: 'absent' } })).toBeGreaterThan(0);
    expect(issues({ guests: { ...guests, comingState: 'absent' } })).toBeGreaterThan(0);
    expect(issues({})).toBeGreaterThan(0);
  });
});

/** Points de la relecture du 29/12/2026. */
describe('cas relevés à la relecture', () => {
  it('une liste copiée d’un courriel donne une personne par adresse ; la ligne de titres et une première case vide ne font pas un invité', () => {
    const names = (text: string) => readGuestLines(text).lines.map((l) => [l.name, l.email]);
    const two = [['Alix', 'alix@exemple.test'], ['Bo Lambert', 'bo@exemple.test']];
    expect(names('Alix <alix@exemple.test>, Bo Lambert <bo@exemple.test>')).toEqual(two);
    expect(names('Alix <alix@exemple.test> ; Bo Lambert <bo@exemple.test>')).toEqual(two);
    expect(names('Nom\tOrganisation\tCourriel\nAlix\tAtelier\talix@exemple.test')).toEqual([two[0]]);
    expect(readGuestLines('\tAccueil\tx@exemple.test')).toMatchObject({ lines: [], unnamed: ['Accueil x@exemple.test'] });
  });
  it('deux homonymes à deux adresses sont deux invités', () => {
    const plan = planGuests(list(), readGuestLines('Jean Martin ; ; a@exemple.test\nJean Martin ; ; b@exemple.test\nJean Martin ; ; a@exemple.test').lines);
    expect([plan.create.length, plan.known.length]).toEqual([2, 1]);
  });
  it('entre deux plages du même temps, la salle est libre', () => {
    const o = grid(m('T1', '9 h – 12 h, 14 h – 17 h', 'A'), m('T2', '12 h 30 – 13 h 30', 'A'), m('T3', '16 h – 18 h', 'A'));
    expect(o.moments.map((x) => x.roomClash)).toEqual([['T3'], [], ['T1']]);
  });
  it('le champ du nom est désigné par la méthode, quel que soit son libellé', () => {
    expect([guestNameKey(def, 'invite'), guestNameKey(def, 'temps_fort'), guestNameKey(def, null), guestNameKey(simpleMethod, 'invite')]).toEqual(['nom', null, null, null]);
  });
});

describe('croisements et accueil (D-1260)', () => {
  const who = (a: string, b: string) => grid(m('T1', '9h-10h', 'Salle 1', { anime_par: a }), m('T2', '9h-10h', 'Salle 2', { anime_par: b })).moments[0]!.speakerClash.length === 1;
  it.each([
    ['Alix Noir, Bruno', 'Bruno'],
    ['Alix Noir et Bruno Petit', 'bruno petit'],
    ['Alix Noir / Bruno Petit', 'Chloé Roux ; Alix Noir'],
    ['Alix Noir (animation)', 'Alix Noir'],
    ['Alix, Bruno', 'Bruno, Chloé'],
    ['Alix et Bruno', 'Chloé et Bruno'],
    ['Alix Noir, Service Eau et Bruno Petit, Service Eau', 'Bruno Petit'],
  ])('« %s » et « %s » : la même personne', (a, b) => expect([who(a, b), who(b, a)]).toEqual([true, true]));
  it.each([
    ['Noir, Alix', 'Noir, Bruno'],
    ['Alix Noir, DSI', 'Bruno Petit, DSI'],
    ['Alix Noir, chargée de mission', 'Bruno Petit, chargée de mission'],
    ['M. et Mme Roux', 'M. et Mme Petit'],
    ['Alix Noir', 'Alix Petit'],
    ['Alix Noir, Service Exemple', 'Bruno Petit, Service Exemple'],
    ['Alix Noir, Directrice générale', 'Bruno Petit, Directrice générale'],
    ['Alix Noir / Service des sports', 'Bruno Petit / Service des sports'],
    ['Alix Noir, Service Eau et Assainissement', 'Bruno Petit, Service Eau et Assainissement'],
    ['Alix Noir / Culture et Patrimoine', 'Bruno Petit / Culture et Patrimoine'],
  ])('« %s » et « %s » : deux personnes', (a, b) => expect(who(a, b)).toBe(false));
  it('une séance qui passe minuit tient encore la salle le lendemain', () => {
    const next = (hours: string) => m('T2', hours, 'Salle 1', { date_temps: '2027-01-16' });
    expect(grid(m('T1', '22h-2h', 'Salle 1'), next('1h-3h')).clashes).toBe(1);
    expect(grid(next('1h-3h'), m('T1', '22h-2h', 'Salle 1')).clashes).toBe(1);
    expect(grid(m('T1', '22h-2h', 'Salle 1'), next('2h-3h')).clashes).toBe(0);
    expect(grid(m('T1', '9h-10h', 'Salle 1'), next('9h-10h')).clashes).toBe(0);
  });
  it('« 9h-12h / 14h-17h » laisse la salle libre à midi', () => expect(grid(m('T1', '9h-12h / 14h-17h', 'Salle 1'), m('T2', '12 h 30 – 13 h 30', 'Salle 1')).clashes).toBe(0));
  it('la feuille d’accueil porte aussi une personne arrivée sans avoir répondu', () => {
    const o = list(g('I1', 'Alix', 'vient'), g('I2', 'Bruno', 'a_inviter', { [guests!.presentField!]: true }), g('I3', 'Chloé'));
    expect([o.counts.coming, o.counts.arrived, o.counts.atDoor]).toEqual([1, 1, 2]);
  });
});
