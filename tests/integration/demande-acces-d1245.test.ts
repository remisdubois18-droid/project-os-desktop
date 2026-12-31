/**
 * D-1245 (UC-18, UC-31) — « Tout ce qui la concerne » dans le vrai espace : une fiche qui décrit la personne est montrée en entier, ses paroles
 * aussi, et un nom absent de la liste se cherche. Un élément qui la cite seulement reste montré par le passage.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import type { PersonTraces } from '../../src/core/people/everything';
import { itemSlots, REQUEST_SLOTS, starterForm } from '../../src/core/forms';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fillWorkbookFile, pageResponse } from '../helpers/reponse-recue';

const NAME = 'Quetzal Dupont';
const FILE_PASSWORD = ['mot', 'de', 'passe', 'essai', 'd1245'].join('-');
let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS', password: 'essai-chiffrement', rememberOnStation: true });
});
afterEach(() => env.cleanup());

const flat = (r: PersonTraces) => r.groups.flatMap((g) => g.entries);
const texts = (r: PersonTraces) => flat(r).map((t) => t.text).join('\n');
function file(name: string, content: string): string {
  const d = join(env.workspacesDir, 'sources');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, name), content);
  return join(d, name);
}
async function project(key: string): Promise<string> {
  const known = METHOD_LIBRARY.filter((e) => e.definition.key === key).at(-1);
  if (known) await app.call('methods.importDefinition', { definition: known.definition });
  return (await app.call('projects.create', { name: 'Fête', methodKey: key })).id;
}
const make = (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields } as never) as Promise<Item>;

describe('D-1245 : une demande d’accès complète', () => {
  it('un invité : toute sa fiche, son statut, ses commentaires et ce qui a changé, sans passer par la liste des personnes', async () => {
    const p = await project('pret.evenement');
    const moment = await make(p, 'temps_fort', 'Visite guidée', { date_temps: '2031-02-01', horaire: '9 h – 10 h', lieu: 'Salle A' });
    const guest = await make(p, 'invite', 'Invité', { nom: NAME, organisation: 'Club Alpha', courriel: 'perso.qd77@exemple.test', accompagnants: 3, temps_forts: [moment.id] });
    await app.call('items.update', { id: guest.id, rev: guest.rev, fields: { courriel: 'nouvelle.qd78@exemple.test' } });
    await app.call('comment.add', { itemId: guest.id, text: 'Ne mange pas d’arachides.' });
    await app.call('cardfile.add', { itemId: guest.id, sourcePath: file('dispense.txt', 'Rien qui la nomme') });
    const other = await make(p, 'invite', 'Invité', { nom: 'Alix Roc', organisation: 'Club Beta', courriel: 'alix@exemple.test' });
    await app.call('comment.add', { itemId: other.id, text: 'Arrive en retard.' });

    expect((await app.call('people.list')).people.map((x) => x.name)).not.toContain(NAME);
    const r = await app.call('people.everything', { name: 'quetzal dupont' });
    const card = flat(r).find((t) => t.itemId === guest.id && t.label === 'Élément')!;
    for (const said of ['Club Alpha', 'nouvelle.qd78@exemple.test', '3', 'Visite guidée', 'Statut : ']) expect(card.text).toContain(said);
    expect(card.text).not.toContain(moment.id);
    for (const said of ['arachides', 'dispense.txt']) expect(texts(r)).toContain(said);
    expect(flat(r).some((t) => t.group === 'journal' && t.text.includes('perso.qd77@exemple.test → nouvelle.qd78@exemple.test'))).toBe(true);
    for (const hidden of ['Club Beta', 'Arrive en retard', 'alix@exemple.test']) expect(texts(r)).not.toContain(hidden);

    const out = join(env.workspacesDir, 'acces.posexport');
    await app.call('people.exportEverything', { name: NAME, destination: out, password: FILE_PASSWORD });
    const page = join(env.workspacesDir, 'acces.html');
    await app.call('people.openEverything', { path: out, password: FILE_PASSWORD, destination: page });
    expect(readFileSync(page, 'utf8')).toContain('Club Alpha');
    expect((await app.call('people.list')).people.map((x) => x.name)).not.toContain(NAME);
  });

  it('un échange de commentaires où elle est nommée est montré avec ses réponses, jamais les autres ; au doute, la ligne le dit (D-1524)', async () => {
    const p = await project('builtin.simple');
    const task = await make(p, 'action', 'Préparer la salle');
    const say = async (text: string, replyTo?: string) => (await app.call('comment.add', { itemId: task.id, text, ...(replyTo ? { replyTo } : {}) })).comments.find((c) => c.text === text)!.id;
    const root = await say(`Vu avec ${NAME}, à mi-temps.`);
    await say('Oui, reprise le 12 mars.', root);
    const asked = await say('Qui tient l’accueil ?');
    await say(`${NAME}, sauf le lundi.`, asked);
    // Un nom plus long peut être celui d'une autre personne : le passage seul, et la ligne dit qu'il y a un échange à lire.
    const longer = await say('Demander à Jean-Quetzal Dupont.');
    await say('Il rappelle demain.', longer);
    const plain = await say('Commander les chaises.');
    await say('C’est fait.', plain);

    const r = await app.call('people.everything', { name: NAME });
    const same = flat(r).filter((t) => t.label === 'Commentaire du même échange').map((t) => t.text);
    expect(same.sort()).toEqual(['Oui, reprise le 12 mars.', 'Qui tient l’accueil ?']);
    const label = (text: string) => flat(r).find((t) => t.group === 'commentaires' && t.text === text)!.label;
    expect(label('Demander à Jean-Quetzal Dupont.')).toBe('Commentaire (échange à lire dans la fiche)');
    expect(label(`Vu avec ${NAME}, à mi-temps.`)).toBe('Commentaire');
    for (const hidden of ['Il rappelle demain', 'Commander les chaises', 'C’est fait']) expect(texts(r)).not.toContain(hidden);
  });

  it('un mot seul est refusé ; un nom déjà dans la liste ouvre sa fiche avec ses autres écritures', async () => {
    await expect(app.call('people.everything', { name: 'Dupont' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('people.add', { name: NAME });
    await app.call('people.merge', { keep: NAME, absorb: 'Q. Dupont', confirmed: true });
    expect((await app.call('people.everything', { name: 'DUPONT Quetzal' })).names).toEqual([NAME, 'Q. Dupont']);
    expect((await app.call('people.everything', { name: 'Personne Inconnue' })).total).toBe(0);
  });

  it('un contact de fournisseur : toute la fiche ; un fournisseur dont une note la cite : le passage seul ; le Journal en français', async () => {
    const card = { otherNames: [], address: '3 rue des Lilas', phone: '0600000001', email: 'accueil@exemple.test' };
    await app.call('suppliers.add', { ...card, name: 'Société Q', contact: NAME, notes: 'Joindre le matin' });
    await app.call('suppliers.add', { ...card, name: `${NAME} SARL`, contact: '', phone: '0600000003', notes: '' });
    await app.call('suppliers.add', { ...card, name: 'Société R', contact: 'Alix Roc', phone: '0600000002', notes: `Remplace ${NAME}` });
    const r = await app.call('people.everything', { name: NAME });
    for (const said of ['Société Q', '0600000001', 'accueil@exemple.test', '3 rue des Lilas', 'Joindre le matin', '0600000003', `Remplace ${NAME}`]) expect(texts(r)).toContain(said);
    expect(texts(r)).not.toContain('0600000002');
    // Une rubrique vide ne laisse pas son nom seul (« Autres écritures : »).
    expect(texts(r)).not.toContain('Autres écritures');
    expect(flat(r).filter((t) => t.group === 'journal').map((t) => t.label)).toEqual(['Fournisseur ajouté à l’annuaire']);
  });

  it('un nom plus long, ou un nom de famille commun, n’ouvre pas la fiche d’une autre personne : le passage seul', async () => {
    const p = await project('pret.evenement');
    const guests: Item[] = [];
    for (const [i, nom] of ['Quetzal Dupont-Lopez', 'Anne-Quetzal Dupont', 'Alix Dupont', 'Mme Quetzal Dupont'].entries()) {
      const guest = await make(p, 'invite', 'Invité', { nom, organisation: `Club ${i}`, courriel: `adresse${i}@exemple.test` });
      await app.call('comment.add', { itemId: guest.id, text: `Remarque numéro ${i}.` });
      guests.push(guest);
    }
    await app.call('suppliers.add', { otherNames: [], address: '', phone: '0600000009', email: '', notes: '', name: 'Société S', contact: 'Quetzal Dupont-Lopez' });
    await app.call('people.add', { name: NAME });
    await app.call('people.merge', { keep: NAME, absorb: 'Dupont', confirmed: true });
    const r = await app.call('people.everything', { name: NAME });
    expect(r.names).toEqual([NAME, 'Dupont']);
    for (const said of ['adresse3@exemple.test', 'Remarque numéro 3']) expect(texts(r)).toContain(said);
    for (const hidden of ['adresse0', 'adresse1', 'adresse2', 'Remarque numéro 0', 'Remarque numéro 1', 'Remarque numéro 2', '0600000009']) expect(texts(r)).not.toContain(hidden);
    // Rien n'est caché : chaque fiche écartée reste nommée, par son passage.
    for (const guest of guests) expect(flat(r).some((t) => t.itemId === guest.id && t.label === 'Élément')).toBe(true);
  });

  it('une partie prenante nommée par son titre est montrée en entier ; une tâche confiée ne montre que le champ', async () => {
    const p = await project('builtin.simple');
    const def = (await app.call('projects.get', { id: p })).method.definition;
    const type = def.objectTypes.find((t) => t.key === 'partie_prenante')!;
    const note = type.fields.find((f) => f.type === 'longtext')!;
    await make(p, 'partie_prenante', `${NAME}, direction`, { [note.key]: 'Réticente au début' });
    await make(p, 'action', 'Préparer la salle', { responsable: NAME, description: 'Ouvrir les fenêtres' });
    const r = await app.call('people.everything', { name: NAME });
    expect(texts(r)).toContain('Réticente au début');
    expect(texts(r)).not.toContain('Ouvrir les fenêtres');
  });

  it('ce qu’elle a répondu à un formulaire, dans un projet et dans les demandes', async () => {
    const p = await project('builtin.simple');
    const type = (await app.call('projects.get', { id: p })).method.definition.objectTypes.find((t) => t.key === 'action')!;
    const slots = itemSlots(type);
    const definition = starterForm({ kind: 'item', typeKey: 'action' }, slots);
    const title = definition.questionnaire.questions[0]!.field.key;
    const form = await app.call('form.save', { projectId: p, definition });
    const page = (await app.call('form.exportFile', { id: form.id, kind: 'page', targetPath: join(env.root, 'f') })).path;
    const reply = file('r.posreponse', pageResponse(readFileSync(page, 'utf8'), NAME, { [title]: 'Un siège adapté', [slots.text!]: 'Mal de dos' }));
    const read = await app.call('form.readResponse', { projectId: p, filePath: reply });
    // La personne qui classe la réponse a retiré la phrase « Transmis par… » : le reçu la rattache encore.
    await app.call('form.acceptResponse', { formId: form.id, filePath: reply, digest: read.digest, title: read.title, fields: { [slots.text!]: 'Mal de dos' } });

    const request = starterForm({ kind: 'request' }, REQUEST_SLOTS);
    const asked = await app.call('form.save', { projectId: null, definition: request });
    const sheet = (await app.call('form.exportFile', { id: asked.id, kind: 'workbook', targetPath: join(env.root, 'd') })).path;
    const book = fillWorkbookFile(sheet, join(env.root, 'd2.xlsx'), { '@nom': NAME, [request.questionnaire.questions[0]!.field.key]: 'Un accueil', need: 'Recevoir le public' });
    const got = await app.call('form.readResponse', { projectId: null, filePath: book });
    await app.call('form.acceptResponse', { formId: asked.id, filePath: book, digest: got.digest, title: got.title, fields: got.fields });
    const r = await app.call('people.everything', { name: NAME });
    for (const said of ['Un siège adapté', 'Mal de dos', 'Un accueil', 'Recevoir le public']) expect(texts(r)).toContain(said);
  });

  it('ses paroles dans une transcription, avec leur instant, et dans le compte rendu ; jamais celles des autres', async () => {
    const p = await project('builtin.simple');
    const m = await make(p, 'reunion', 'Point', { date_reunion: '2026-12-29' });
    await app.call('recordings.setNotice', { notice: { purpose: 'compte rendu', controller: 'x', recipients: 'y', contact: 'z', other: '' } } as never);
    await app.call('recordings.recordConsent', { meetingId: m.id, decision: 'granted', participantsInformed: true });
    const vtt = `WEBVTT\n\n00:00:01.000 --> 00:00:05.000\n<v ${NAME}>Je serai en arrêt après mon opération.</v>\n\n01:02:06.000 --> 01:02:09.000\n<v Alix Roc>Bon courage.</v>\n\n01:02:10.000 --> 01:02:12.000\n<v ${NAME}>Merci beaucoup.</v>\n`;
    await app.call('recordings.importTranscript', { meetingId: m.id, sourcePath: file('s.vtt', vtt), platform: 'Teams', authorizedBy: 'Alix Roc', authorizedOn: '2026-12-29' } as never);
    const r = await app.call('people.everything', { name: NAME });
    const said = flat(r).filter((t) => t.field === 'Ses paroles');
    expect(said.map((t) => t.text)).toEqual(['[0:01] Je serai en arrêt après mon opération. [1:02:10] Merci beaucoup.']);
    expect(texts(r)).not.toContain('Bon courage');
    expect(flat(r).some((t) => t.label === 'Transcription' && t.text === NAME)).toBe(false);
  });
});
