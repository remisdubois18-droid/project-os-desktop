/** D-1432 (UC-18) : « Tout ce qui la concerne » cherche aussi les courriels et téléphones des fiches qui décrivent la personne. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import type { PersonTraces } from '../../src/core/people/everything';
import { testEnv, type TestEnv } from '../helpers/backend';

const NAME = 'Quetzal Dupont';
const FILE_PASSWORD = ['mot', 'de', 'passe', 'essai', 'd1432'].join('-');
let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS', password: 'essai-chiffrement', rememberOnStation: true });
  await app.call('methods.importDefinition', { definition: METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.evenement').at(-1)!.definition });
  projectId = (await app.call('projects.create', { name: 'Fête', methodKey: 'pret.evenement' })).id;
});
afterEach(() => env.cleanup());

const flat = (r: PersonTraces) => r.groups.flatMap((g) => g.entries);
const make = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields } as never) as Promise<Item>;
function file(name: string, content: string): string {
  const d = join(env.workspacesDir, 'sources');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, name), content);
  return join(d, name);
}

describe('D-1432 : recherche par le courriel et le téléphone', () => {
  it('un invité : ce qui ne porte que son adresse ou son numéro est trouvé, par le passage seul', async () => {
    await make('invite', 'Invité', { nom: NAME, organisation: 'Club Alpha', courriel: 'perso.qd77@exemple.test' });
    await make('action', NAME, { description: '06 00 00 00 01' });
    const twin = await make('invite', 'Invité', { nom: 'Q. Dupond', organisation: 'Club Beta', courriel: 'Perso.QD77@exemple.test' });
    const action = await make('action', 'Rappeler', { description: 'Joindre au +33 6 00 00 00 01 avant midi' });
    await app.call('comment.add', { itemId: action.id, text: 'Écrit à perso.qd77@exemple.test hier.' });
    await app.call('cardfile.add', { itemId: action.id, sourcePath: file('liste.txt', 'Présents : roc@exemple.test ; perso.qd77@exemple.test') });
    await app.call('cardfile.add', { itemId: action.id, sourcePath: file('autre.txt', 'Présents : roc@exemple.test') });
    await make('action', 'Autre', { description: 'Joindre au 06 00 00 00 02 ou autre.qd77@exemple.test' });

    // La même adresse est sur la fiche d'un autre nom : elle n'est pas cherchée d'office, et l'écran le dit.
    const first = await app.call('people.everything', { name: NAME });
    expect(first.contacts).toEqual(['06 00 00 00 01']);
    expect(first.missing).toContain('Non cherché, car aussi à un service ou à une autre personne : perso.qd77@exemple.test.');
    expect(flat(first).some((t) => t.itemId === twin.id)).toBe(false);
    expect(flat(first).some((t) => t.itemId === action.id && t.text.includes('+33 6 00 00 00 01'))).toBe(true);

    const contacts = ['06 00 00 00 01', 'perso.qd77@exemple.test'];
    const r = await app.call('people.everything', { name: NAME, contacts });
    expect(r.contacts.sort()).toEqual(contacts);
    expect(r.missing).toEqual([]);
    const of = (itemId: string) => flat(r).filter((t) => t.itemId === itemId && t.group !== 'journal');
    // Même adresse sous un autre nom : à vérifier, le reste de la fiche n'est pas montré.
    expect(of(twin.id).map((t) => [t.field, t.text])).toEqual([['Courriel', 'Perso.QD77@exemple.test']]);
    expect(of(action.id).map((t) => t.label).sort()).toEqual(['Commentaire', 'Pièce jointe qui porte son courriel ou son téléphone', 'Élément']);
    expect(of(action.id).find((t) => t.group === 'documents')).toMatchObject({ field: '« liste.txt »', text: 'Présents : roc@exemple.test ; perso.qd77@exemple.test' });
    expect(flat(r).map((t) => t.text).join('\n')).not.toMatch(/Club Beta|06 00 00 00 02|autre\.qd77/);

    // L'export dit ce qui a été cherché, et cherche pareil.
    const [out, page] = [join(env.workspacesDir, 'acces.posexport'), join(env.workspacesDir, 'acces.html')];
    await app.call('people.exportEverything', { name: NAME, contacts, destination: out, password: FILE_PASSWORD });
    await app.call('people.openEverything', { path: out, password: FILE_PASSWORD, destination: page });
    const html = readFileSync(page, 'utf8');
    for (const said of ['Courriels et téléphones cherchés : ', 'avant midi', 'hier.', 'liste.txt']) expect(html).toContain(said);
    // Aucun contact ne va au Journal.
    const trace = await app.call('people.everything', { name: 'Personne Inconnue', contacts: ['perso.qd77@exemple.test'] });
    expect(flat(trace).filter((t) => t.group === 'journal' && t.label.includes('accès'))).toEqual([]);
  });

  it('une adresse donnée à la main remplace celles des fiches ; une valeur illisible est refusée', async () => {
    const action = await make('action', 'Rappeler', { description: 'Voir avec nouvelle.qd78@exemple.test' });
    await make('invite', 'Invité', { nom: NAME, courriel: 'perso.qd77@exemple.test' });
    expect(flat(await app.call('people.everything', { name: NAME })).some((t) => t.itemId === action.id)).toBe(false);
    const r = await app.call('people.everything', { name: NAME, contacts: ['nouvelle.qd78@exemple.test'] });
    expect(r.contacts).toEqual(['nouvelle.qd78@exemple.test']);
    expect(flat(r).some((t) => t.itemId === action.id)).toBe(true);
    expect((await app.call('people.everything', { name: NAME, contacts: [] })).contacts).toEqual([]);
    await expect(app.call('people.everything', { name: NAME, contacts: ['12'] })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('fournisseur et participant : leurs contacts sont lus, l’adresse d’un service non ; une autre fiche au même numéro dit son nom', async () => {
    const card = { otherNames: [], address: '', notes: '' };
    await app.call('suppliers.add', { ...card, name: 'Société Q', contact: NAME, phone: '0600000001', email: 'accueil@exemple.test' });
    await app.call('suppliers.add', { ...card, name: 'Société R', contact: 'Alix Roc', phone: '06.00.00.00.01', email: 'accueil@exemple.test' });
    const m = (await app.call('meetings.schedule', { projectId, title: 'Point', date: '2026-12-02' })).meeting.id;
    await app.call('meetings.addParticipant', { meetingId: m, name: NAME, email: 'reunion.qd@exemple.test' });
    const first = await app.call('people.everything', { name: NAME });
    expect(first.contacts).toEqual(['reunion.qd@exemple.test']);
    expect(first.missing).toEqual(['Non cherché, car aussi à un service ou à une autre personne : accueil@exemple.test ; 0600000001.']);
    const r = await app.call('people.everything', { name: NAME, contacts: ['0600000001'] });
    const other = flat(r).filter((t) => t.label === 'Fournisseur de l’annuaire' && t.field !== null);
    expect(other.map((t) => [t.field, t.text])).toEqual([['Téléphone (fiche « Société R »)', '06.00.00.00.01']]);
  });
});
