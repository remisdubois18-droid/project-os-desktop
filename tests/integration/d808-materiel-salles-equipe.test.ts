/** D-808 avec l'équipe assemblée : une salle prise l'est pour tous, et deux réservations faites en même temps se montrent. */
import { describe, expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, membre, ordinateur, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { dansJours } from '../helpers/jours-a-venir';

equipeAssemblee();
const DATE = dansJours(30);
const quand = { startAt: `${DATE}T09:00`, endAt: `${DATE}T10:00`, quantity: 1, itemId: null };
const jour = (o: Ordinateur) => o.call('bookings.list', { from: `${DATE}T00:00`, to: `${dansJours(31)}T00:00` });

describe('D-808, équipe assemblée', () => {
  it('la réservation d’un projet que l’autre n’a pas prend la salle, sans dire le projet', async () => {
    const { bo } = await projetPartage();
    const prive = (await ana.call('projects.create', { name: 'Projet réservé à Ana', code: 'ANA', methodKey: 'builtin.simple' })).id;
    const { id } = await ana.call('bookings.addThing', { name: 'Salle A', kind: 'room', place: '', count: 1, notes: '' });
    await ana.call('bookings.save', { ...quand, thingId: id, label: 'Entretien', projectId: prive });
    await tour(ana, bo);
    const [vue] = await jour(bo);
    expect(vue).toMatchObject({ thingName: 'Salle A', label: 'Entretien', project: 'unknown', createdBy: 'Ana' });
    expect(JSON.stringify(vue)).not.toContain('Projet réservé à Ana');
    expect((await bo.call('bookings.save', { ...quand, thingId: id, label: '', projectId: null })).saved).toBeNull();
    expect(vue!.may).toBeNull();
    await expect(bo.call('bookings.cancel', { id: vue!.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(bo.call('bookings.save', { ...quand, thingId: id, label: 'Pris', projectId: null, id: vue!.id, rev: vue!.rev, anyway: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 90_000);

  it('deux ordinateurs réservent la même heure hors ligne : les deux restent, en conflit, partout pareil', async () => {
    const { bo, projet } = await projetPartage();
    const { id } = await ana.call('bookings.addThing', { name: 'Salle A', kind: 'room', place: '', count: 1, notes: '' });
    await tour(ana, bo);
    await ana.call('bookings.save', { ...quand, thingId: id, label: 'Ana', projectId: projet });
    await bo.call('bookings.save', { ...quand, thingId: id, label: 'Bo', projectId: null });
    await tour(ana, bo, ana);
    for (const o of [ana, bo]) expect((await jour(o)).map((b) => [b.label, b.clash]).sort()).toEqual([['Ana', true], ['Bo', true]]);
    const deBo = (await jour(ana)).find((b) => b.label === 'Bo')!;
    await ana.call('bookings.cancel', { id: deBo.id });
    await tour(ana, bo);
    expect((await jour(bo)).map((b) => [b.label, b.clash])).toEqual([['Ana', false]]);
  }, 90_000);

  it('chacun n’est prévenu que des conflits de ses réservations ; la réunion déplacée par un autre emmène la réservation partout', async () => {
    const { bo, projet } = await projetPartage();
    const { id } = await ana.call('bookings.addThing', { name: 'Salle A', kind: 'room', place: '', count: 1, notes: '' });
    const { meeting } = await ana.call('meetings.schedule', { projectId: projet, title: 'Point', date: '2031-01-07', hours: { start: '09:00', end: '10:00', timeZone: 'Europe/Paris' }, fields: {} });
    await ana.call('bookings.save', { ...quand, startAt: '2031-01-07T09:00', endAt: '2031-01-07T10:00', thingId: id, label: 'Ana', projectId: projet, itemId: meeting.id });
    await ana.call('bookings.saveSeries', { thingId: id, quantity: 1, label: 'Série', projectId: null, ifTaken: 'ask', slots: ['2031-02-04', '2031-02-11'].map((j) => ({ startAt: `${j}T09:00`, endAt: `${j}T10:00`, itemId: null })) });
    await tour(ana, bo);
    await bo.call('bookings.save', { ...quand, startAt: '2031-01-08T09:00', endAt: '2031-01-08T10:00', thingId: id, label: 'Bo', projectId: null });
    const item = await bo.call('items.get', { id: meeting.id });
    await bo.call('items.update', { id: item.id, rev: item.rev, fields: { date_reunion: '2031-01-08' } });
    expect(await bo.call('bookings.takeMoved', {})).toMatchObject([{ label: 'Ana', clash: true }]);
    await tour(bo, ana);
    expect(await ana.call('bookings.takeMoved', {})).toEqual([]);
    for (const [o, mienne, autre] of [[ana, 'Ana', 'Bo'], [bo, 'Bo', 'Ana']] as const) expect((await o.call('bookings.conflicts', {})).map((c) => [c.booking.label, c.others.map((x) => x.label)])).toEqual([[mienne, [autre]]]);
    const serie = (await bo.call('bookings.list', {})).filter((b) => b.label === 'Série');
    expect(serie).toHaveLength(2);
    expect(serie[0]!.seriesId).toBe(serie[1]!.seriesId);
    // Bo annule la série d'Ana, puis la remet : elle reste à Ana, que ses conflits préviennent.
    for (const b of await bo.call('bookings.cancelSeries', { id: serie[0]!.id })) await bo.call('bookings.save', { thingId: id, startAt: b.startAt, endAt: b.endAt, quantity: 1, label: b.label, projectId: null, itemId: null, restoring: true, seriesId: b.seriesId, cancelledId: b.id });
    await tour(bo, ana);
    expect((await ana.call('bookings.list', {})).filter((b) => b.label === 'Série').map((b) => b.createdBy)).toEqual(['Ana', 'Ana']);
  }, 90_000);

  it('un projet effacé ou retiré quelque part ne libère la salle pour personne, et la réservation garde une issue', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const { id } = await ana.call('bookings.addThing', { name: 'Salle A', kind: 'room', place: '', count: 1, notes: '' });
    await ana.call('bookings.save', { ...quand, thingId: id, label: 'Atelier', projectId: projet, itemId: fiche });
    await tour(ana, bo);
    const { rev } = (await ana.call('projects.get', { id: projet })).project;
    await ana.call('projects.delete', { id: projet, rev });
    await ana.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    await bo.call('bookings.save', { ...quand, startAt: `${DATE}T14:00`, endAt: `${DATE}T15:00`, thingId: id, label: 'Bo', projectId: projet });
    await tour(ana, bo, ana, bo);
    // Ana est administratrice ; Bo n'annule que la sienne.
    for (const [o, may] of [[ana, 'cancel'], [bo, null]] as const) expect((await jour(o)).map((b) => [b.label, b.project, b.may])).toEqual([['Atelier', 'unknown', may], ['Bo', 'unknown', 'cancel']]);
    for (const b of await jour(ana)) await ana.call('bookings.cancel', { id: b.id });
    await tour(ana, bo);
    for (const o of [ana, bo]) expect(await jour(o)).toEqual([]);
  }, 90_000);

  it('sorte et exemplaires changés chacun de son côté ne donnent pas une salle à cinq exemplaires', async () => {
    const { bo } = await projetPartage();
    const f = { name: 'Tablette', kind: 'equipment' as const, place: '', count: 1, notes: '' };
    const t = await ana.call('bookings.addThing', f);
    await tour(ana, bo);
    await ana.call('bookings.updateThing', { ...f, id: t.id, rev: 1, kind: 'room' });
    await bo.call('bookings.updateThing', { ...f, id: t.id, rev: 1, count: 5 });
    await tour(ana, bo, ana);
    const lues = await Promise.all([ana, bo].map(async (o) => (await o.call('bookings.things', {})).things.map((x) => [x.kind, x.count])));
    expect(lues[0]).toEqual(lues[1]);
    expect(lues[0]).not.toEqual([['room', 5]]);
  }, 90_000);

  it('en Lecture, un projet clôturé n’ouvre pas l’annulation ; sorti de l’équipe, ses salles se lisent seulement', async () => {
    const { bo, projet } = await projetPartage();
    const { id } = await ana.call('bookings.addThing', { name: 'Salle A', kind: 'room', place: '', count: 1, notes: '' });
    const b = (await ana.call('bookings.save', { ...quand, thingId: id, label: 'Atelier', projectId: projet })).saved!;
    const prive = (await ana.call('projects.create', { name: 'Projet réservé à Ana', code: 'ANA', methodKey: 'builtin.simple' })).id;
    const c = (await ana.call('bookings.save', { ...quand, startAt: `${DATE}T14:00`, endAt: `${DATE}T15:00`, thingId: id, label: 'Entretien', projectId: prive })).saved!;
    const lecture = (await ana.equipe()).profiles.find((p) => p.name === 'Lecture')!.id;
    const deBo = (await membre(bo)).id;
    await ana.call('team.setAccess', { projectId: projet, memberId: deBo, access: { kind: 'profile', profileId: lecture } });
    const { rev } = (await ana.call('projects.get', { id: projet })).project;
    await ana.call('projects.close', { id: projet, rev, kind: 'approved', comment: 'Fini' });
    await tour(ana, bo);
    expect((await jour(bo)).map((x) => x.may)).toEqual([null, null]);
    expect((await jour(ana)).map((x) => x.may)).toEqual(['cancel', 'change']);
    await expect(bo.call('bookings.cancel', { id: b.id })).rejects.toThrow();
    await ana.call('team.removeMember', { memberId: deBo });
    await tour(ana, bo);
    // Sorti de l'équipe, ce qu'elle partageait reste en lecture, comme ses autres listes communes ; ce qui s'ajoute n'est qu'à lui.
    await expect(bo.call('bookings.cancel', { id: c.id })).rejects.toThrow();
    await bo.call('bookings.addThing', { name: 'Salle de Bo', kind: 'room', place: '', count: 1, notes: '' });
  }, 90_000);

  it('une réservation suit l’identité du membre, pas le nom affiché (EQ-3, EQ-7, D-857)', async () => {
    const { bo } = await projetPartage();
    const prive = (await ana.call('projects.create', { name: 'Projet réservé à Ana', code: 'ANA', methodKey: 'builtin.simple' })).id;
    const { id } = await ana.call('bookings.addThing', { name: 'Salle A', kind: 'room', place: '', count: 1, notes: '' });
    await ana.call('bookings.save', { ...quand, thingId: id, label: 'Entretien', projectId: prive });
    await tour(ana, bo);
    const [vueBo] = await jour(bo);
    // Bo se donne le même nom qu'Ana (deux homonymes, permis dans une équipe).
    await bo.call('profile.update', { name: 'Ana', acknowledged: true, sharedName: true });
    // La réservation porte « Ana », mais elle reste à Ana : l'identité ne suit pas le nom.
    expect(vueBo!.createdBy).toBe('Ana');
    expect(vueBo!.mine).toBe(false);
    await expect(bo.call('bookings.cancel', { id: vueBo!.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Ana se renomme : sa réservation reste la sienne, ses conflits resteraient visibles.
    await ana.call('profile.update', { name: 'Ana Dupont', acknowledged: true });
    const [vueAna] = await jour(ana);
    expect(vueAna!.mine).toBe(true);
    expect(await ana.call('bookings.cancel', { id: vueAna!.id })).toMatchObject({ thingName: 'Salle A' });
  }, 90_000);

  it('une réservation annulée par un autre prévient qui l’avait faite (EQ-6)', async () => {
    const { bo } = await projetPartage();
    const { id } = await ana.call('bookings.addThing', { name: 'Salle A', kind: 'room', place: '', count: 1, notes: '' });
    const resa = (await ana.call('bookings.save', { ...quand, thingId: id, label: 'Atelier', projectId: null })).saved!;
    await tour(ana, bo);
    // Réservation sans projet : chacun peut l'annuler. Bo annule celle d'Ana, puis Bo dépose et Ana lit.
    await bo.call('bookings.cancel', { id: resa.id });
    await tour(bo, ana);
    // Rien pour Bo, qui a annulé ; un avis pour Ana, au nom de Bo, qu'elle peut écarter.
    expect(await bo.call('bookings.cancelledForMe', {})).toEqual([]);
    const avis = await ana.call('bookings.cancelledForMe', {});
    expect(avis).toHaveLength(1);
    expect(avis[0]).toMatchObject({ byName: 'Bo' });
    expect(avis[0]!.title).toContain('Salle A');
    await ana.call('bookings.dismissCancelNotice', { id: avis[0]!.id });
    await tour(ana, bo);
    expect(await ana.call('bookings.cancelledForMe', {})).toEqual([]);
  }, 90_000);

  it('une salle retirée alors qu’elle est réservée prévient qui l’avait réservée (EQ-8)', async () => {
    const { bo } = await projetPartage();
    const { id } = await ana.call('bookings.addThing', { name: 'Salle A', kind: 'room', place: '', count: 1, notes: '' });
    await tour(ana, bo);
    await bo.call('bookings.save', { ...quand, thingId: id, label: 'Bo', projectId: null });
    await tour(ana, bo);
    // Ana retire la salle de la liste ; la réservation de Bo reste, dans une salle hors service.
    await ana.call('bookings.retireThing', { id, retired: true });
    await tour(ana, bo);
    expect((await bo.call('bookings.inRetired', {})).map((b) => [b.thingName, b.mine])).toEqual([['Salle A', true]]);
    // Ana n'a pas de réservation dans cette salle : rien à ce titre pour elle.
    expect(await ana.call('bookings.inRetired', {})).toEqual([]);
  }, 90_000);

  it('un membre entré après coup reçoit les salles et ce qui est réservé', async () => {
    const { id } = await ana.call('bookings.addThing', { name: 'Véhicule', kind: 'equipment', place: '', count: 2, notes: '' });
    await ana.call('bookings.save', { ...quand, thingId: id, label: 'Visite', projectId: null });
    await ana.echange();
    const cleo = await ordinateur('Cleo');
    await admet(ana, cleo);
    await tour(ana, cleo);
    expect((await cleo.call('bookings.things', {})).things.map((t) => t.name)).toEqual(['Véhicule']);
    expect((await jour(cleo)).map((b) => b.label)).toEqual(['Visite']);
  }, 90_000);
});
