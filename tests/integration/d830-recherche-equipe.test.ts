/** D-830 avec l'équipe assemblée : un membre trouve l'annuaire et les salles de l'équipe, jamais le déroulé d'un projet qu'il n'a pas. */
import { describe, expect, it } from 'vitest';
import { ana, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const trouve = async (o: Ordinateur, query: string) => (await o.call('search.run', { query, includeArchived: true, includeTrash: true })).hits.map((h) => `${h.kind}:${h.title}`);

describe('D-830, équipe assemblée', () => {
  it('ce qui est commun se trouve chez l’autre ; le déroulé d’un projet partagé aussi, celui d’un projet privé non', async () => {
    const { bo, projet } = await projetPartage();
    const prive = (await ana.call('projects.create', { name: 'Réservé à Ana', methodKey: 'builtin.simple' })).id;
    await ana.call('suppliers.add', { name: 'Zéphyr Froid', otherNames: [], contact: '', phone: '01', email: '', address: '', notes: '' });
    const { id } = await ana.call('bookings.addThing', { name: 'Zéphyr', kind: 'room', place: '', count: 1, notes: '' });
    await ana.call('bookings.save', { thingId: id, startAt: '2027-01-12T09:00', endAt: '2027-01-12T10:00', quantity: 1, label: 'Zéphyr secret', projectId: prive, itemId: null });
    for (const [projectId, title] of [[projet, 'Zéphyr partagé'], [prive, 'Zéphyr privé']] as const) await ana.call('runsheet.create', { projectId, title, startAt: '2027-01-12T20:00:00.000Z' });
    expect((await trouve(bo, 'zéphyr'))).toEqual([]);
    await tour(ana, bo);
    const communs = ['runsheet:Zéphyr partagé', 'supplier:Zéphyr Froid', 'thing:Zéphyr'];
    expect((await trouve(bo, 'zéphyr')).sort()).toEqual(communs);
    expect((await trouve(ana, 'zéphyr')).sort()).toEqual(['booking:Zéphyr secret', 'runsheet:Zéphyr partagé', 'runsheet:Zéphyr privé', 'supplier:Zéphyr Froid', 'thing:Zéphyr']);
    // Le motif d'une réservation faite pour un projet que l'autre n'a pas ne se trouve que chez elle (D-1380).
    expect([await trouve(ana, 'secret'), await trouve(bo, 'secret')]).toEqual([['booking:Zéphyr secret'], []]);
  }, 90_000);
});
