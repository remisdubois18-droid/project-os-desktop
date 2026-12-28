/** D-808 avec l'équipe assemblée : une salle prise l'est pour tous, et deux réservations faites en même temps se montrent. */
import { describe, expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, ordinateur, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const quand = { startAt: '2027-01-12T09:00', endAt: '2027-01-12T10:00', quantity: 1, itemId: null };
const jour = (o: Ordinateur) => o.call('bookings.list', { from: '2027-01-12T00:00', to: '2027-01-13T00:00' });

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
    await expect(bo.call('bookings.cancel', { id: vue!.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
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
