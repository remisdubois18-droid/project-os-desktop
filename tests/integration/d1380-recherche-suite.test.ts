/** D-1380 : la recherche générale trouve une réservation par son motif, un formulaire, un rappel et un modèle de projet, avec et sans son index. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SearchService } from '../../src/backend/modules/search/service';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { itemSlots, starterForm } from '../../src/core/forms/model';
import { simpleMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projet: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.root}/espace`, name: 'Essai' });
  projet = (await app.call('projects.create', { name: 'Messagerie', code: 'MES', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const cherche = (query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });
const noms = async (query: string, more: Record<string, unknown> = {}) => (await cherche(query, more)).hits.map((h) => `${h.kind}:${h.title}`);

let salle: string | null = null;
async function reserver(label: string, day: string, projectId: string | null = null) {
  salle ??= (await app.call('bookings.addThing', { name: 'Horizon', kind: 'room', place: '', count: 9, notes: '' })).id;
  return (await app.call('bookings.save', { thingId: salle, startAt: `${day}T09:00`, endAt: `${day}T10:00`, quantity: 1, label, projectId, itemId: null })).saved!;
}
beforeEach(() => {
  salle = null;
});
const formulaire = (title: string, projectId: string | null) => {
  const slots = itemSlots(simpleMethod.objectTypes.find((t) => t.key === 'action')!);
  const start = projectId === null ? null : starterForm({ kind: 'item', typeKey: 'action' }, slots);
  return app.call('form.save', { projectId, definition: { ...start!, questionnaire: { ...start!.questionnaire, title } } });
};
const contenu = (description: string) => ({ schemaVersion: 1 as const, methodKey: 'builtin.simple', methodVersion: simpleMethod.version, methodName: 'Méthode simple', description, projectFields: {}, projectDays: {}, projectPeople: {}, roles: [], methodRoles: {}, labels: [], phases: [], items: [], links: [] });

describe('D-1380, ce qui est trouvé', () => {
  it('une réservation par son motif : sa salle, sa date, son projet s’il est ici', async () => {
    const b = await reserver('Atelier cadrage', '2031-01-12', projet);
    expect((await cherche('cadrage')).hits).toMatchObject([{ kind: 'booking', id: b.id, title: 'Atelier cadrage', projectId: projet, projectName: 'Messagerie', day: '2031-01-12', typeLabel: 'Horizon · le 12/01/2031, de 9 h à 10 h' }]);
    await reserver('', '2031-01-13');
    // Le nom de la famille seul ne fait pas défiler tout le calendrier.
    expect(await noms('réservation')).toEqual([]);
    expect(await noms('réservation atelier')).toEqual(['booking:Atelier cadrage']);
    await app.call('bookings.cancel', { id: b.id });
    expect(await noms('cadrage')).toEqual([]);
  });

  it('un formulaire par son nom et ses questions', async () => {
    const f = await formulaire('Demande de matériel', projet);
    expect((await cherche('demande matériel')).hits).toMatchObject([{ kind: 'form', id: f.id, projectId: projet }]);
    expect(await noms('formulaire matériel', { projectId: projet })).toEqual(['form:Demande de matériel']);
  });

  it('un rappel par son texte, avec l’élément visé ; élément à la corbeille : le rappel se tait', async () => {
    const a = await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Commander' });
    await app.call('reminder.create', { itemId: a.id, note: 'Relancer Camille', when: { kind: 'at', at: '2031-01-12T09:00:00.000Z' } });
    await app.call('reminder.create', { itemId: null, note: 'Arroser le ficus', when: { kind: 'at', at: '2031-01-12T09:00:00.000Z' } });
    expect((await cherche('relancer')).hits).toMatchObject([{ kind: 'reminder', itemId: a.id, projectId: projet }]);
    expect((await cherche('relancer')).hits[0]!.typeLabel).toContain('sur « Commander »');
    expect((await cherche('ficus')).hits).toMatchObject([{ kind: 'reminder', itemId: null, projectId: null }]);
    await app.call('items.delete', { id: a.id, rev: a.rev });
    expect(await noms('relancer')).toEqual([]);
  });

  it('un modèle de projet par son nom ou sa description ; archivé, seulement avec les éléments archivés', async () => {
    const m = await app.call('projecttemplate.create', { title: 'Déménagement type', content: contenu('Pour changer de locaux') });
    for (const q of ['déménagement', 'changer locaux', 'modèle déménagement']) expect(await noms(q), q).toEqual(['model:Déménagement type']);
    await app.call('projecttemplate.archive', { id: m.id, archived: true });
    expect(await noms('déménagement')).toEqual([]);
    expect((await cherche('déménagement', { includeArchived: true })).hits).toMatchObject([{ id: m.id, state: 'archived' }]);
  });

  it('l’index suit chaque écriture et rend la même chose que la lecture directe', async () => {
    const b = await reserver('Atelier cadrage', '2031-01-12', projet);
    const f = await formulaire('Demande de matériel', projet);
    const a = await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Commander le matériel', fields: { echeance: '2031-01-20' } });
    const r = await app.call('reminder.create', { itemId: a.id, note: 'Relancer Camille', when: { kind: 'due', daysBefore: 2, time: '09:00' } });
    const m = await app.call('projecttemplate.create', { title: 'Déménagement type', content: contenu('Matériel et locaux') });
    const direct = new SearchService(app.requireSession(), { index: false });
    const indexed = app.requireSession().service<SearchService>('search', (x) => new SearchService(x));
    const pareil = async () => {
      for (const query of ['cadrage', 'matériel', 'relancer', 'réservation', 'rappel camille', 'ma', 'modèle', 'formulaire', 'type'])
        for (const more of [{}, { projectId: projet }, { includeArchived: true, includeTrash: true }]) {
          const asked = { query, includeArchived: false, includeTrash: false, ...more };
          expect(await indexed.run(asked), query).toEqual(await direct.run(asked));
        }
    };
    await noms('matériel');
    await pareil();
    await app.call('bookings.save', { thingId: b.thingId, startAt: b.startAt, endAt: b.endAt, quantity: 1, label: 'Revue finale', projectId: projet, itemId: null, id: b.id, rev: b.rev });
    expect([await noms('cadrage'), await noms('revue')]).toEqual([[], ['booking:Revue finale']]);
    await app.call('reminder.update', { id: r.id, rev: r.rev, note: 'Appeler Louis' });
    expect([await noms('relancer'), await noms('louis')]).toEqual([[], ['reminder:Appeler Louis']]);
    await app.call('projecttemplate.update', { id: m.id, title: 'Installation type', rev: m.rev });
    expect([await noms('déménagement'), await noms('installation')]).toEqual([[], ['model:Installation type']]);
    await app.call('form.remove', { id: f.id, rev: f.rev });
    expect(await noms('demande')).toEqual([]);
    await pareil();
    await app.call('items.delete', { id: a.id, rev: a.rev });
    await pareil();
  });
});
