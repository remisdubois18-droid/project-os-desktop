/** D-801, D-802 : places, situation de chaque personne, inscriptions prévues, présences, rappels, exemple du Studio. Aujourd'hui : 28/12/2026. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { calledFields, convocationText, namesFrom, peopleFrom, planRegistrations, presenceAllowed, recordAttendance, registrationTitle, resolveTrainingConfig, sessionsToClose, toConvoke, trainingDeadlines, trainingOverview, validateTrainingConfig, withRecommendedTraining, type Presence, type TrainingCall } from '../../src/core/training';

const TODAY = '2026-12-28';
const def: MethodDefinition = withRecommendedTraining({ ...simpleMethod, key: 'test.formations', version: '1.0.0' });
const config = resolveTrainingConfig(def).config!;
const item = (typeKey: string, ref: string, fields: FieldValues, state: string | null): Item => ({ id: ref, projectId: 'p1', typeKey, ref, title: `Titre ${ref}`, state, fields, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
const course = (fields: FieldValues = {}) => item('formation', 'F1', fields, null);
const session = (ref: string, fields: FieldValues, state = 'prevue') => item('session_formation', ref, { formation: 'F1', ...fields }, state);
let n = 0;
const reg = (personne: string, session: string | null, state = 'inscrite', more: FieldValues = {}) => item('inscription', `I${++n}`, { formation: 'F1', personne, session, ...more }, state);
const run = (...items: Item[]) => trainingOverview(def, config, items, TODAY);
const cell = (person: string, ...items: Item[]) => run(...items).people.find((p) => p.person === person)?.cells.F1;

const next = session('S1', { date_session: '2027-01-15', places: 2 });
const past = session('S0', { date_session: '2026-12-10' });

describe('places', () => {
  it('celles de la session, sinon de la formation, sinon sans limite', () => {
    const s = (c: Item, x: Item) => run(c, x, reg('Alix', x.id)).courses[0]!.sessions[0]!;
    expect(s(course({ places: 12 }), next)).toMatchObject({ seats: 2, taken: 1, left: 1 });
    expect(s(course({ places: 12 }), past)).toMatchObject({ seats: 12, left: 11 });
    expect(s(course(), past)).toMatchObject({ seats: null, left: null });
    expect(s(course({ places: 12 }), session('S2', { places: 0 }))).toMatchObject({ seats: 0, left: -1 });
  });
  it('une inscription annulée rend sa place, une absence la garde', () => {
    const o = run(course(), next, reg('Alix', 'S1', 'annulee'), reg('Bo', 'S1', 'absence'), reg('Cam', 'S1'));
    expect(o.courses[0]!.sessions[0]).toMatchObject({ taken: 2, left: 0 });
    expect(o.people.map((p) => p.person)).toEqual(['Bo', 'Cam']);
  });
});

describe('où en est chaque personne', () => {
  it('à placer, session prévue, présence à noter, absence, formation suivie', () => {
    const items = [course(), next, past, session('S3', { date_session: '2027-02-01' }, 'annulee')];
    expect(cell('A', ...items, reg('A', null))).toMatchObject({ status: 'to_place' });
    expect(cell('A', ...items, reg('A', 'S3'))).toMatchObject({ status: 'to_place' });
    expect(cell('A', ...items, reg('A', 'inconnue'))).toMatchObject({ status: 'to_place' });
    expect(cell('A', ...items, reg('A', 'S1'))).toMatchObject({ status: 'registered', date: '2027-01-15' });
    expect(cell('A', ...items, reg('A', 'S0'))).toMatchObject({ status: 'pending' });
    expect(cell('A', ...items, reg('A', 'S0', 'absence'))).toMatchObject({ status: 'absent' });
    expect(cell('A', ...items, reg('A', 'S0', 'suivie'))).toMatchObject({ status: 'trained', date: '2026-12-10', validUntil: null });
  });
  it('une session sur plusieurs jours n’est passée qu’après le dernier', () => {
    const s = (dernier_jour: string) => session('S4', { date_session: '2026-12-20', dernier_jour });
    expect(cell('A', course(), s(TODAY), reg('A', 'S4'))!.status).toBe('registered');
    expect(cell('A', course(), s('2026-12-27'), reg('A', 'S4'))!.status).toBe('pending');
  });
  it('à refaire quand la validité est passée, signalée 60 jours avant', () => {
    const c = course({ validite_mois: 12 });
    const on = (formee_le: string) => cell('A', c, reg('A', null, 'suivie', { formee_le }));
    expect(on('2025-12-27')).toMatchObject({ status: 'redo', validUntil: '2026-12-27' });
    expect(on('2025-12-28')).toMatchObject({ status: 'trained', soon: true });
    expect(on('2026-02-26')).toMatchObject({ status: 'trained', soon: true });
    expect(on('2026-02-27')).toMatchObject({ status: 'trained', soon: false });
  });
  it('plusieurs inscriptions : la meilleure situation, et la validité la plus longue', () => {
    const c = course({ validite_mois: 12 });
    expect(cell('A', c, next, past, reg('A', 'S0', 'absence'), reg('A', 'S1'))!.status).toBe('registered');
    expect(cell('A', c, reg('A', null, 'suivie', { formee_le: '2024-01-01' }), reg('A', null, 'suivie', { formee_le: '2026-06-01' }))).toMatchObject({ status: 'trained', validUntil: '2027-06-01' });
    expect(cell('A', c, reg('A', null, 'suivie', { formee_le: '2026-06-01' }), reg('A', null, 'suivie', { formee_le: '2024-01-01' }))).toMatchObject({ status: 'trained', validUntil: '2027-06-01' });
  });
  it('compte les personnes à jour pour toutes leurs formations', () => {
    const other = item('formation', 'F2', {}, null);
    const o = run(course(), other, reg('A', null, 'suivie'), item('inscription', 'IX', { formation: 'F2', personne: 'A' }, 'inscrite'), reg('B', null, 'suivie'));
    expect(o.counts).toMatchObject({ people: 2, upToDate: 1, trained: 2, toPlace: 1 });
  });
});

describe('inscrire', () => {
  it('lit une liste collée : puces, numéros et doublons retirés, virgule gardée', () => {
    expect(namesFrom('- Alix Martin\n2. Bo  Lambert\n\nAlix Martin\nDurand, Cam;Dom')).toEqual(['Alix Martin', 'Bo Lambert', 'Durand, Cam', 'Dom']);
    // Une autre casse ne crée pas une seconde personne ; un nom déjà connu garde son écriture.
    expect(namesFrom('BO LAMBERT\nbo lambert\nDom\ndom', ['Bo Lambert', 'Alix Martin'])).toEqual(['Bo Lambert', 'Dom']);
  });
  it('remplit la session, puis met les autres en attente ; personne n’est inscrit deux fois', () => {
    const waiting = reg('Bo', null);
    const o = run(course(), next, waiting, reg('Cam', null, 'suivie'));
    expect(planRegistrations(o, 'F1', 'S1', ['Bo', 'Cam', 'Dom', 'Eli'])).toEqual({ place: [{ person: 'Bo', registrationId: waiting.id }], create: [{ person: 'Dom', placed: true }, { person: 'Eli', placed: false }], skipped: ['Cam'] });
    expect(planRegistrations(o, 'F1', null, ['Bo', 'Dom'])).toEqual({ place: [], create: [{ person: 'Dom', placed: false }], skipped: ['Bo'] });
  });
  it('une absence se réinscrit ; une formation à refaire bientôt aussi, mais une seule fois', () => {
    expect(planRegistrations(run(course(), next, past, reg('A', 'S0', 'absence')), 'F1', 'S1', ['A']).create).toEqual([{ person: 'A', placed: true }]);
    const soon = [course({ validite_mois: 12 }), next, reg('A', null, 'suivie', { formee_le: '2026-01-10' })];
    expect(planRegistrations(run(...soon), 'F1', 'S1', ['A']).create).toHaveLength(1);
    expect(planRegistrations(run(...soon, reg('A', 'S1')), 'F1', 'S1', ['A']).skipped).toEqual(['A']);
  });
  it('le titre ne porte jamais le nom de la personne', () => {
    expect(registrationTitle('Premiers secours')).toBe('Inscription : Premiers secours');
  });
});

describe('présences', () => {
  it('écrit la date et le statut, et efface la date d’une présence reprise', async () => {
    const [a, b, c] = [reg('A', 'S0'), reg('B', 'S0'), reg('C', 'S0', 'suivie', { formee_le: '2026-12-10' })];
    const calls: unknown[] = [];
    const call = (async (method: string, p: { id: string; rev: number }) => {
      calls.push([method, p]);
      const was = [a, b, c].find((i) => i.id === p.id)!;
      return { ...was, rev: p.rev + 1 };
    }) as unknown as TrainingCall;
    const marks = new Map<string, Presence>([[a.id, 'present'], [b.id, 'absent'], [c.id, 'unknown']]);
    expect(await recordAttendance(call, config, [a, b, c], marks, '2026-12-10')).toEqual({ present: 1, absent: 1 });
    expect(calls).toEqual([
      ['items.update', { id: a.id, rev: 1, fields: { formee_le: '2026-12-10' } }],
      ['items.transition', { id: a.id, rev: 2, to: 'suivie' }],
      ['items.transition', { id: b.id, rev: 1, to: 'absence' }],
      ['items.update', { id: c.id, rev: 1, fields: { formee_le: null } }],
      ['items.transition', { id: c.id, rev: 2, to: 'inscrite' }],
    ]);
  });
});

describe('rappels', () => {
  it('une ligne par session à noter et une par formation à refaire, sans nom de personne', () => {
    const items = [course({ validite_mois: 12 }), past, next, reg('Alix', 'S0'), reg('Bo', 'S1'), reg('Cam', null, 'suivie', { formee_le: '2025-11-01' }), reg('Dom', null, 'suivie', { formee_le: '2026-01-15' })];
    expect(trainingDeadlines(def, items, TODAY, null).map((d) => [d.item.ref, d.date, d.title])).toEqual([
      ['S0', '2026-12-10', 'Présences à noter : Titre S0'],
      ['F1', '2026-11-01', 'Formation à refaire pour 2 personnes : Titre F1'],
    ]);
    expect(trainingDeadlines(simpleMethod, items, TODAY, null)).toEqual([]);
  });
});

describe('réglage', () => {
  it('l’exemple rend une méthode valable, sans rien remplacer, et ne se pose qu’une fois', () => {
    for (const base of [simpleMethod, phasesMethod]) {
      const out = withRecommendedTraining(base);
      expect(validateMethodDefinition(out).issues ?? []).toEqual([]);
      expect(resolveTrainingConfig(out).issues).toEqual([]);
      expect(out.objectTypes.slice(0, base.objectTypes.length)).toEqual(base.objectTypes);
      expect(withRecommendedTraining(out)).toBe(out);
    }
  });
  it('réglages refusés, avec leur raison', () => {
    const bad = (part: Partial<typeof config.registrations>) => validateTrainingConfig({ ...config, registrations: { ...config.registrations, ...part } }, def).issues.map((i) => i.message);
    expect(bad({ trainedState: 'inscrite' })[0]).toContain('doit être un statut terminé');
    expect(bad({ absentState: 'inscrite' })).toContain('Le statut « absence » doit être différent du statut « inscrite ».');
    expect(bad({ registeredState: 'absence', absentState: 'inscrite' })).toContain('Le statut « inscrite » doit être le premier statut de l’inscription.');
    expect(bad({ sessionField: 'formation' })[0]).toContain('doit désigner');
    expect(validateTrainingConfig({ ...config, sessions: { ...config.sessions, typeKey: 'formation' } }, def).issues[0]!.message).toContain('trois types différents');
  });
});

describe('relecture : cas limites', () => {
  const yearly = course({ validite_mois: 12 });
  it('suivie sans date alors qu’elle se refait : la date est à noter, la personne n’est pas à jour', () => {
    const o = run(yearly, reg('A', null, 'suivie'));
    expect(o.people[0]).toMatchObject({ missing: 1, cells: { F1: { status: 'undated' } } });
    expect(o.counts.upToDate).toBe(0);
    expect(cell('A', course(), reg('A', null, 'suivie'))!.status).toBe('trained');
  });
  it('un nombre de mois démesuré vaut « sans limite »', () => {
    expect(cell('A', course({ validite_mois: 1e9 }), reg('A', null, 'suivie', { formee_le: '2020-01-01' }))).toMatchObject({ status: 'trained', validUntil: null });
  });
  it('déjà réinscrite : plus de rappel pour la formation bientôt à refaire', () => {
    const items = [yearly, next, reg('A', null, 'suivie', { formee_le: '2026-01-15' })];
    expect(trainingDeadlines(def, items, TODAY, null)).toHaveLength(1);
    expect(trainingDeadlines(def, [...items, reg('A', 'S1')], TODAY, null)).toEqual([]);
  });
  it('formation annulée : aucune présence à noter', () => {
    const o = run(course(), past, reg('A', 'S0'));
    expect(sessionsToClose(o).map((s) => s.ref)).toEqual(['S0']);
    expect(sessionsToClose({ ...o, courses: o.courses.map((c) => ({ ...c, cancelled: true })) })).toEqual([]);
  });
  it('deux inscriptions sans nom restent deux lignes', () => {
    expect(run(course(), reg('', null, 'suivie'), reg('', null)).people).toHaveLength(2);
  });
  it('un statut annulé ne peut pas servir d’absence', () => {
    expect(validateTrainingConfig({ ...config, registrations: { ...config.registrations, absentState: 'annulee' } }, def).issues[0]!.message).toContain('ni terminé ni annulé');
  });
  it('un passage non prévu, commenté ou réservé se fait dans la fiche', () => {
    const with_ = (transitions: unknown[]) => ({ ...def, workflows: def.workflows.map((w) => (w.states.some((s) => s.key === 'suivie') ? { ...w, transitions } : w)) }) as MethodDefinition;
    const r = reg('A', 'S0');
    expect(presenceAllowed(def, config, r, 'present', TODAY)).toBe(true);
    expect(presenceAllowed(with_([{ from: 'inscrite', to: 'absence' }]), config, r, 'present', TODAY)).toBe(false);
    expect(presenceAllowed(with_([{ from: 'inscrite', to: 'suivie', commentRequired: true }]), config, r, 'present', TODAY)).toBe(false);
    expect(presenceAllowed(with_([{ from: 'inscrite', to: 'suivie', roles: ['decideur'] }]), config, r, 'present', TODAY)).toBe(false);
    expect(presenceAllowed(with_([{ from: 'inscrite', to: 'suivie' }]), config, r, 'present', TODAY)).toBe(true);
  });
});

/** D-1114 : adresses gardées à l'inscription, personnes à convoquer, texte et champs notés. */
describe('convoquer à une session', () => {
  it('l’adresse collée à côté du nom entre dans l’inscription ; une même personne n’est lue qu’une fois', () => {
    const read = peopleFrom('Alix Martin <alix@exemple.test>\nBo Lambert; bo@exemple.test\nCam Petit\nalix martin\nseule@exemple.test');
    expect(read.names).toEqual(['Alix Martin', 'Bo Lambert', 'Cam Petit']);
    expect([...read.emails]).toEqual([['Alix Martin', 'alix@exemple.test'], ['Bo Lambert', 'bo@exemple.test']]);
    expect(read.unnamed).toEqual(['seule@exemple.test']);
  });
  it('seules les personnes inscrites à une session à venir sont convoquées', () => {
    const of = (...items: Item[]) => toConvoke(run(...items).courses[0]!.sessions[0]!).map((r) => r.person);
    expect(of(course(), next, reg('Alix', 'S1'), reg('Bo', 'S1', 'annulee'), reg('Cam', null))).toEqual(['Alix']);
    expect(of(course(), past, reg('Alix', 'S0'))).toEqual([]);
    expect(of(course(), session('S1', { date_session: '2027-01-15' }, 'annulee'), reg('Alix', 'S1'))).toEqual([]);
  });
  it('le texte dit quand, où et qui forme, sans aucun nom de personne inscrite', () => {
    const o = run(course(), session('S1', { date_session: '2027-01-15', horaires: '9 h – 12 h', lieu: 'Salle A', formateur: 'Sacha' }), reg('Alix Martin', 'S1', 'inscrite', { courriel: 'alix@exemple.test', convoquee_le: '2026-12-20' }));
    const s = o.courses[0]!.sessions[0]!;
    const { subject, body } = convocationText('Premiers secours', s);
    expect(subject).toBe('Convocation : Premiers secours');
    expect(body).toContain('Quand : le 15/01/2027, 9 h – 12 h\nOù : Salle A\nQui forme : Sacha');
    expect(body).not.toContain('Alix');
    expect(s.registrations[0]).toMatchObject({ email: 'alix@exemple.test', calledOn: '2026-12-20' });
    expect(calledFields(config, TODAY, 'a@exemple.test')).toEqual({ courriel: 'a@exemple.test', convoquee_le: TODAY });
  });
  it('sans champ dans la méthode, rien ne se note', () => {
    const { emailField: _e, calledField: _c, ...registrations } = config.registrations;
    expect(calledFields({ ...config, registrations }, TODAY, 'a@exemple.test')).toBeNull();
  });
});
