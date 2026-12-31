/** D-1210 : une réservation faite avant l'équipe reste à la personne, qui choisit de la montrer ; un avis d'annulation dit ce qui s'est vraiment passé. */
import { describe, expect, it } from 'vitest';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { dansJours } from '../helpers/jours-a-venir';
import { regles } from '../helpers/postes';

equipeAssemblee();
const [UN, DEUX, TROIS] = [dansJours(30), dansJours(31), dansJours(32)] as const;
const salle = { kind: 'room' as const, place: '', count: 1, notes: '' };
const resa = (thingId: string, jour: string, label: string) => ({ thingId, quantity: 1, label, projectId: null, itemId: null, startAt: `${jour}T09:00`, endAt: `${jour}T10:00` });
const reserve = async (o: Ordinateur, thingId: string, jour: string, label: string, anyway = false) => (await o.call('bookings.save', { ...resa(thingId, jour, label), anyway })).saved!;
const lues = async (o: Ordinateur) => (await o.call('bookings.list', {})).map((b) => [b.label, b.createdBy, b.mine]);
const avis = async (o: Ordinateur) => (await o.call('bookings.cancelledForMe', {})).map((a) => [a.title, a.byName]);
const remet = (o: Ordinateur, b: Awaited<ReturnType<typeof reserve>>) => o.call('bookings.save', { ...resa(b.thingId, b.startAt.slice(0, 10), b.label), restoring: true, seriesId: null, cancelledId: b.id });

/** Bo a sa salle et ses réservations, puis entre dans l'équipe avec un projet où il écrit. */
async function boArrive(): Promise<{ bo: Ordinateur; id: string }> {
  const bo = await ordinateur('Bo');
  const { id } = await bo.call('bookings.addThing', { ...salle, name: 'Salle de Bo' });
  await reserve(bo, id, UN, 'Entretien annuel');
  await reserve(bo, id, DEUX, 'Point avec Zoé');
  await admet(ana, bo);
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
  await tour(ana, bo, ana);
  return { bo, id };
}

describe('réservations d’avant l’équipe', () => {
  it('restent à la personne, qui apprend un conflit ; hors d’une équipe, aucune identité ne s’écrit', async () => {
    const { bo, id } = await boArrive();
    expect(bo.s.db.all('SELECT DISTINCT created_by_member AS m FROM bookings_slots')).toEqual([{ m: null }]);
    expect(await lues(bo)).toEqual([['Entretien annuel', 'Bo', true], ['Point avec Zoé', 'Bo', true]]);
    await reserve(bo, id, UN, 'Prise deux fois', true);
    expect((await bo.call('bookings.conflicts', {})).length).toBe(2);
  }, 90_000);

  it('celles qu’une version précédente a rangées sous le profil restent à la personne aussi', async () => {
    const { bo } = await boArrive();
    bo.s.db.run('UPDATE bookings_slots SET created_by_member = ?', bo.s.actor.id);
    expect((await lues(bo)).map(([, , mine]) => mine)).toEqual([true, true]);
  }, 90_000);

  it('se montrent à l’équipe seulement si la personne le veut, avec « Occupé » ou avec leur motif', async () => {
    const { bo, id } = await boArrive();
    // La salle n'est encore qu'à Bo : rien à montrer.
    expect(await bo.call('bookings.hiddenFromTeam', {})).toEqual([]);
    await reserve(bo, id, TROIS, 'Dans l’équipe');
    await tour(bo, ana);
    expect(await lues(ana)).toEqual([['Dans l’équipe', 'Bo', false]]);
    expect((await bo.call('bookings.hiddenFromTeam', {})).map((b) => b.label)).toEqual(['Entretien annuel', 'Point avec Zoé']);
    expect(await bo.call('bookings.showToTeam', { busy: true })).toHaveLength(2);
    await tour(bo, ana);
    expect(await lues(ana)).toEqual([['Occupé', 'Bo', false], ['Occupé', 'Bo', false], ['Dans l’équipe', 'Bo', false]]);
    expect(await bo.call('bookings.hiddenFromTeam', {})).toEqual([]);
    // Ana voit la salle prise, et l'annulation de Bo se dit à Bo.
    expect((await ana.call('bookings.save', resa(id, UN, 'Réunion d’Ana'))).saved).toBeNull();
    const [premiere] = await ana.call('bookings.list', {});
    await ana.call('bookings.cancel', { id: premiere!.id });
    await tour(ana, bo);
    expect(await avis(bo)).toEqual([['Salle de Bo', 'Ana']]);
  }, 90_000);

  it('avec leur motif, si la personne le choisit', async () => {
    const { bo, id } = await boArrive();
    await reserve(bo, id, TROIS, 'Dans l’équipe');
    await bo.call('bookings.showToTeam', { busy: false });
    await tour(bo, ana);
    expect((await lues(ana)).map(([label]) => label)).toEqual(['Entretien annuel', 'Point avec Zoé', 'Dans l’équipe']);
  }, 90_000);
});

describe('avis d’annulation', () => {
  async function anaReserve() {
    const { bo } = await projetPartage();
    const { id } = await ana.call('bookings.addThing', { ...salle, name: 'Salle bleue' });
    const b = await reserve(ana, id, UN, 'Comité');
    await tour(ana, bo);
    return { bo, id, b };
  }

  it('part avec la réservation remise, et ne revient pas quand la personne l’annule elle-même', async () => {
    const { bo, b } = await anaReserve();
    await bo.call('bookings.cancel', { id: b.id });
    await tour(bo, ana);
    expect(await avis(ana)).toEqual([['Salle bleue', 'Bo']]);
    await remet(bo, b);
    await tour(bo, ana);
    expect(await avis(ana)).toEqual([]);
    const [remise] = await ana.call('bookings.list', {});
    expect(remise).toMatchObject({ createdBy: 'Ana', mine: true });
    await ana.call('bookings.cancel', { id: remise!.id });
    await tour(ana, bo);
    expect(await avis(ana)).toEqual([]);
  }, 90_000);

  it('« J’ai vu » l’efface, et rien d’autre ne se dit ensuite', async () => {
    const { bo, b } = await anaReserve();
    await bo.call('bookings.cancel', { id: b.id });
    await tour(bo, ana);
    const [a] = await ana.call('bookings.cancelledForMe', {});
    await ana.call('bookings.dismissCancelNotice', { id: a!.id });
    await tour(ana, bo);
    expect(await avis(ana)).toEqual([]);
    expect(bo.s.db.all('SELECT id FROM booking_cancel_notices')).toEqual([]);
  }, 90_000);
});

describe('un avis dit ce qui s’est passé', () => {
  it('se lit d’après la réservation annulée, et ne s’efface que par la personne prévenue', async () => {
    const { bo } = await projetPartage();
    const { id } = await ana.call('bookings.addThing', { ...salle, name: 'Salle bleue' });
    const garde = await reserve(ana, id, UN, 'Comité');
    const annulee = await reserve(ana, id, DEUX, 'Atelier');
    await tour(ana, bo);
    const deAna = (await membre(ana)).id;
    // Un avis pour une réservation toujours là ne se montre pas.
    bo.marque();
    bo.s.tx(() => bo.s.db.run("INSERT INTO booking_cancel_notices (id, booking_id, for_member, by_name, title, span, at) VALUES (?, ?, ?, 'Cleo', 'Salle bleue', 'demain', ?)", bo.s.newEntityId(), garde.id, deAna, bo.s.now()));
    await tour(bo, ana);
    expect(await avis(ana)).toEqual([]);
    await bo.call('bookings.cancel', { id: annulee.id });
    await tour(bo, ana);
    expect(await avis(ana)).toEqual([['Salle bleue', 'Bo']]);
    // Les contrôles de Bo ne jouent plus : celui d'Ana suffit.
    bo.marque();
    bo.triche = true;
    teamChangesOf(bo.s).useLaw(regles());
    bo.s.tx(() => bo.s.db.run('DELETE FROM booking_cancel_notices WHERE booking_id = ?', annulee.id));
    await tour(bo, ana);
    expect(await avis(ana)).toEqual([['Salle bleue', 'Bo']]);
  }, 90_000);
});
