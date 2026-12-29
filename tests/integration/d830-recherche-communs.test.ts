/** D-830 : la recherche générale trouve les fournisseurs, les salles, le matériel et les déroulés, avec et sans son index, et suit chaque changement. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SearchService } from '../../src/backend/modules/search/service';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projet: string;
const vide = { otherNames: [] as string[], contact: '', phone: '', email: '', address: '', notes: '' };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.root}/espace`, name: 'Essai' });
  projet = (await app.call('projects.create', { name: 'Messagerie', code: 'MES', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const cherche = (query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });
const noms = async (query: string, more: Record<string, unknown> = {}) => (await cherche(query, more)).hits.map((h) => `${h.kind}:${h.title}`);
const nord = () => app.call('suppliers.add', { ...vide, name: 'Nord Énergie', otherNames: ['N.E. Services'], contact: 'Camille Petit', phone: '01 23 45 67 89', email: 'contact@nord.exemple.fr', address: '3 rue des Tilleuls', notes: 'Dépannage le week-end' });
const salle = () => app.call('bookings.addThing', { name: 'Horizon', kind: 'room', place: 'Premier étage', count: 1, notes: 'Écran mural' });
async function bascule() {
  const { id } = await app.call('runsheet.create', { projectId: projet, title: 'Passage au nouveau serveur', startAt: new Date(2027, 0, 12, 21, 30).toISOString() });
  return app.call('runsheet.addStep', { id, track: 'main', kind: 'step', title: 'Couper les accès', offsetMin: 0, durationMin: 10, assignee: 'Hugo Bernard' });
}

describe('D-830, ce qui est trouvé', () => {
  it('un fournisseur par chacune de ses coordonnées, à aucun projet ; son téléphone se lit sur la ligne', async () => {
    const f = await nord();
    for (const q of ['nord energie', 'services', 'camille', '23 45', 'contact@nord', 'tilleuls', 'dépannage', 'fournisseur nord']) expect(await noms(q), q).toEqual(['supplier:Nord Énergie']);
    expect((await cherche('nord')).hits).toMatchObject([{ kind: 'supplier', id: f.id, projectId: null, projectName: null, itemId: null, typeLabel: 'Camille Petit · 01 23 45 67 89 · contact@nord.exemple.fr', state: null, snippet: '' }]);
    expect((await cherche('dépannage')).hits[0]).toMatchObject({ snippet: 'Dépannage le week-end', snippetField: 'note' });
    // Nommer la famille ne cache pas l'extrait.
    expect((await cherche('fournisseur dépannage')).hits[0]).toMatchObject({ snippet: 'Dépannage le week-end', snippetField: 'note' });
  });

  it('une salle, un matériel ; retiré de la liste, seulement avec les éléments archivés', async () => {
    const s = await salle();
    await app.call('bookings.addThing', { name: 'Tablette', kind: 'equipment', place: '', count: 5, notes: '' });
    expect((await cherche('salle horizon')).hits).toMatchObject([{ kind: 'thing', id: s.id, projectId: null, typeLabel: 'Salle · Premier étage', snippet: '' }]);
    expect((await cherche('tablette')).hits[0]!.typeLabel).toBe('Matériel · 5 exemplaires');
    await app.call('bookings.retireThing', { id: s.id, retired: true });
    expect(await noms('horizon')).toEqual([]);
    expect((await cherche('horizon', { includeArchived: true })).hits).toMatchObject([{ id: s.id, state: 'archived' }]);
  });

  it('un déroulé par son nom ou une étape : une seule ligne, dans son projet, avec son état et son début', async () => {
    const r = await bascule();
    for (const q of ['nouveau serveur', 'couper', 'hugo', 'serveur couper bernard']) expect(await noms(q), q).toEqual(['runsheet:Passage au nouveau serveur']);
    expect((await cherche('couper')).hits).toMatchObject([{ kind: 'runsheet', id: r.id, projectId: projet, projectName: 'Messagerie', projectCode: 'MES', typeLabel: 'En préparation · début prévu le 12/01/2027 à 21:30', snippet: 'Couper les accès' }]);
    await app.call('projects.close', { id: projet, rev: (await app.call('projects.get', { id: projet })).project.rev, kind: 'approved', comment: 'Terminé' });
    expect((await cherche('couper')).hits).toMatchObject([{ projectState: 'closed' }]);
  });

  it('un projet choisi, son préfixe ou un critère écartent ce qui n’est à aucun projet', async () => {
    await nord();
    await salle();
    await bascule();
    const action = await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Prévenir Nord Énergie' });
    expect(await noms('nord', { projectId: projet })).toEqual([`card:${action.title}`]);
    expect(await noms('serveur', { projectId: projet })).toEqual(['runsheet:Passage au nouveau serveur']);
    expect(await noms('nord', { criteria: { status: 'open' } })).toEqual([`card:${action.title}`]);
    expect(await noms(`MES · ${action.ref}`)).toEqual([`card:${action.title}`]);
    expect((await noms('nord')).sort()).toEqual([`card:${action.title}`, 'supplier:Nord Énergie']);
  });
});

describe('D-830, l’index', () => {
  it('suit chaque écriture, et rend la même chose que la lecture directe', async () => {
    const f = await nord();
    const s = await salle();
    const r = await bascule();
    expect(await noms('nord')).toHaveLength(1);
    const kinds = app.requireSession().db.all<{ kind: string }>("SELECT DISTINCT kind FROM temp.search_docs WHERE kind IN ('supplier', 'thing', 'runsheet') ORDER BY kind");
    expect(kinds.map((k) => k.kind)).toEqual(['runsheet', 'supplier', 'thing']);
    const direct = new SearchService(app.requireSession(), { index: false });
    const indexed = app.requireSession().service<SearchService>('search', (x) => new SearchService(x));
    for (const query of ['nord', 'fournisseur', 'salle', 'horizon étage', 'couper', 'ma', 'déroulé hugo', 'rien du tout']) {
      for (const includeArchived of [false, true]) expect(await indexed.run({ query, includeTrash: true, includeArchived }), query).toEqual(await direct.run({ query, includeTrash: true, includeArchived }));
    }

    await app.call('suppliers.update', { ...f, name: 'Sud Chauffage', otherNames: [] });
    // L'ancien nom reste parmi les autres écritures (D-786).
    expect(await noms('énergie')).toEqual(['supplier:Sud Chauffage']);
    await app.call('bookings.updateThing', { id: s.id, rev: s.rev, name: 'Panorama', kind: 'room', place: '', count: 1, notes: '' });
    expect([await noms('horizon'), await noms('panorama')]).toEqual([[], ['thing:Panorama']]);
    const step = r.steps[0]!;
    await app.call('runsheet.updateStep', { id: r.id, stepId: step.id, rev: step.rev, title: 'Fermer les boîtes', offsetMin: 0, durationMin: 10 });
    expect([await noms('couper'), await noms('boîtes')]).toEqual([[], ['runsheet:Passage au nouveau serveur']]);
    await app.call('runsheet.removeStep', { id: r.id, stepId: step.id });
    expect(await noms('boîtes')).toEqual([]);
    await app.call('runsheet.remove', { id: r.id });
    expect(await noms('serveur')).toEqual([]);
    const [now] = (await app.call('suppliers.list', {})).suppliers;
    await app.call('suppliers.remove', { id: now!.id, rev: now!.rev });
    expect(await noms('chauffage')).toEqual([]);
  });
});
