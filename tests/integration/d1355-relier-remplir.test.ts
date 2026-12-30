/**
 * D-1355, D-1356 : Claude et ChatGPT proposent de relier deux éléments et de remplir les autres champs. Vraies demandes HTTP sur l'adresse locale. Non
 * essayé ici : les applications Claude et ChatGPT elles-mêmes.
 */
import { request } from 'node:http';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { hybride_1_0_0 as hybride } from '../../src/core/methods/library/hybride-1.0.0';
import type { DataClassKey } from '../../src/core/providers/data-classes';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projet: string;
let code: string;
const TOUT: DataClassKey[] = ['project.long-text', 'project.people', 'project.amounts'];

/** La méthode d'essai, avec des champs ajoutés à l'action. */
const methode: MethodDefinition = structuredClone(hybride);
methode.key = 'user.essai_champs';
methode.objectTypes
  .find((t) => t.key === 'action')!
  .fields.push(
    { key: 'x_client', label: 'Nom du client', type: 'text' },
    { key: 'x_note', label: 'Compte rendu long', type: 'longtext' },
    { key: 'x_taille', label: 'Taille', type: 'number', min: 0, max: 100 },
    { key: 'x_cout', label: 'Coût estimé', type: 'number', format: 'amount' },
    { key: 'x_urgent', label: 'Urgent', type: 'boolean' },
    { key: 'x_visite', label: 'Jour de visite', type: 'date' },
    { key: 'x_avis', label: 'Avis', type: 'enum', options: [{ key: 'bon', label: 'Bon' }, { key: 'mia', label: 'Voir Mia Durand' }, { key: 'vieux', label: 'Ancien', retired: true }] },
    { key: 'x_lieux', label: 'Lieux', type: 'multienum', options: [{ key: 'nord', label: 'Nord' }, { key: 'sud', label: 'Sud ; annexe' }] },
    { key: 'x_relecteurs', label: 'Relecteurs', type: 'people' },
    { key: 'x_tel', label: 'Téléphone du site', type: 'text', format: 'phone' },
    { key: 'x_dir', label: 'Direction', type: 'enum', options: [{ key: 'a', label: 'DirA' }, { key: 'b', label: 'DirB' }] },
    { key: 'x_service', label: 'Service', type: 'enum', optionsFrom: 'x_dir', options: [{ key: 's1', label: 'S1', parents: ['a'] }, { key: 's2', label: 'S2', parents: ['b'] }] },
    { key: 'x_page', label: 'Page', type: 'url' },
    { key: 'x_double', label: 'Taille doublée', type: 'number', formula: { op: 'mul', args: [{ field: 'x_taille' }, { value: 2 }] } as never },
    { key: 'x_lie', label: 'Élément voisin', type: 'reference', refType: 'action' },
  );

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methode });
  for (const name of ['Mia Durand', 'Paul Vidal']) await app.call('people.add', { name });
  projet = (await app.call('projects.create', { name: 'Paie', code: 'PAIE', methodKey: methode.key, methodVersion: methode.version })).id;
  await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Appeler Mia Durand', fields: { responsable: 'Mia Durand' } });
  await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Relire', fields: { responsable: 'Paul Vidal', x_client: 'Héliotrope' } });
  await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Publier', fields: {} });
});
afterEach(() => env.cleanup());

async function ouvrir(classes: DataClassKey[] = [], propose = true): Promise<void> {
  await app.call('assistantReading.open', { app: 'claude', projectIds: [projet], classes, propose, consent: true });
  code = (await app.call('assistantReading.newCode', { app: 'claude' })).code;
}
function lire(name: string, args: unknown = {}): Promise<{ text: string; isError: boolean }> {
  const port = Object.values(app.settings.get().assistantReading)[0]!.port;
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${code}` } }, (res) => {
      let t = '';
      res.on('data', (c) => (t += c));
      res.on('end', () => {
        const { result } = JSON.parse(t);
        resolve({ text: result.content[0].text, isError: result.isError });
      });
    });
    req.on('error', reject);
    req.end(JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name, arguments: args } }));
  });
}
const proposer = async (...changements: unknown[]) => {
  const repere = /Repère pour « proposer » : ([0-9a-f]{8})/.exec((await lire('projets')).text)![1]!;
  return lire('proposer', { projet, repere, changements });
};
const enAttente = () => app.call('proposals.list', { projectId: projet, status: ['pending'] });
const element = async (ref: string) => (await app.call('items.list', { projectId: projet })).find((i) => i.ref === ref)!;
const liens = () => app.call('links.list', { projectId: projet });
const relier = (reference: string, relation: string, avec: string) => ({ nature: 'relier', reference, relation, avec });
const remplir = (nom: string, valeur: unknown, reference = 'A-2') => proposer({ nature: 'modifier', reference, champs: [{ nom, valeur }] });

describe('relier deux éléments (D-1355)', () => {
  it('rien n’est relié avant l’accord ; accepter pose le lien dans le bon sens', async () => {
    await ouvrir();
    expect(await proposer({ ...relier('A-2', 'attend', 'A-1'), pourquoi: 'Ordre' }, relier('A-2', 'bloque', 'A-3'), relier('A-1', 'reliee', 'A-3'))).toMatchObject({ isError: false, text: expect.stringContaining('3 changements reçus') });
    expect(await liens()).toEqual([]);
    const [a1, a2, a3] = [await element('A-1'), await element('A-2'), await element('A-3')];
    const attente = await enAttente();
    expect(attente.map((p) => [p.targetItemId, p.payload.link, p.stale])).toEqual([
      [a2.id, { toId: a1.id, kind: 'depends_on' }, false],
      [a3.id, { toId: a2.id, kind: 'depends_on' }, false],
      [a1.id, { toId: a3.id, kind: 'relates' }, false],
    ]);
    for (const p of attente) {
      const fait = await app.call('proposals.accept', { id: p.id });
      expect(fait.proposal).toMatchObject({ status: 'accepted', stale: false, payload: { link: p.payload.link } });
    }
    expect((await liens()).map((l) => [l.fromId, l.toId, l.kind])).toEqual([[a2.id, a1.id, 'depends_on'], [a3.id, a2.id, 'depends_on'], [a1.id, a3.id, 'relates']]);
    expect((await element('A-2')).title).toBe('Relire');
  });

  it('déjà relié ou boucle : même réponse qu’un lien possible ; la personne voit la boucle et ne peut pas l’accepter', async () => {
    const [a1, a2] = [await element('A-1'), await element('A-2')];
    await app.call('links.create', { projectId: projet, fromId: a2.id, toId: a1.id, kind: 'depends_on' });
    await app.call('links.create', { projectId: projet, fromId: a2.id, toId: a1.id, kind: 'relates' });
    await ouvrir();
    const possible = await proposer(relier('A-3', 'attend', 'A-1'));
    expect(await proposer(relier('A-2', 'attend', 'A-1'))).toEqual(possible);
    expect(await proposer(relier('A-1', 'reliee', 'A-2'))).toEqual(possible);
    expect(await enAttente()).toHaveLength(1);
    expect(await proposer(relier('A-1', 'attend', 'A-2'))).toEqual(possible);
    const boucle = (await enAttente())[1]!;
    expect(boucle.stale).toBe(true);
    await expect(app.call('proposals.accept', { id: boucle.id })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('boucle') });
    expect(await liens()).toHaveLength(2);
    await app.call('proposals.reject', { id: boucle.id });
  });

  it('un élément mis à la corbeille, ou un lien posé entre-temps, rend la proposition impossible', async () => {
    await ouvrir();
    await proposer(relier('A-2', 'attend', 'A-1'), relier('A-3', 'attend', 'A-2'));
    const [a1, a2, a3] = [await element('A-1'), await element('A-2'), await element('A-3')];
    await app.call('links.create', { projectId: projet, fromId: a3.id, toId: a2.id, kind: 'depends_on' });
    await app.call('items.delete', { id: a1.id, rev: a1.rev });
    expect((await enAttente()).map((p) => p.stale)).toEqual([true, true]);
  });

  it('élément absent, lui-même, relation manquante ou demande mêlée : refusés ; une même demande n’est gardée qu’une fois', async () => {
    await ouvrir();
    const reunion = await app.call('items.create', { projectId: projet, typeKey: 'reunion', title: 'Entretien', fields: { date_reunion: '2027-01-11' } });
    const r = await proposer(
      relier('A-2', 'attend', 'A-99'),
      relier('A-2', 'attend', reunion.ref),
      relier('A-2', 'attend', 'A-2'),
      { nature: 'relier', reference: 'A-2', avec: 'A-1' },
      { ...relier('A-2', 'attend', 'A-1'), titre: 'Autre' },
      { nature: 'modifier', reference: 'A-2', titre: 'Autre', avec: 'A-1' },
      { ...relier('A-2', 'attend', 'A-1'), champs: [{ nom: 'Taille', valeur: '3' }] },
      relier('A-2', 'attend', 'A-1'),
      relier('A-1', 'bloque', 'A-2'),
    );
    await proposer(relier('A-1', 'reliee', 'A-3'), relier('A-3', 'reliee', 'A-1'));
    expect(r.text.match(/^- n° \d/gm)).toHaveLength(7);
    expect(await enAttente()).toHaveLength(2);
  });

  it('un élément effacé pour de bon emporte les demandes qui le relient', async () => {
    await ouvrir();
    await proposer(relier('A-2', 'attend', 'A-1'), relier('A-2', 'attend', 'A-3'));
    const a1 = await element('A-1');
    await app.call('items.delete', { id: a1.id, rev: a1.rev });
    await app.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id: a1.id }] });
    expect(await enAttente()).toHaveLength(1);
  });
});

describe('remplir les autres champs (D-1356)', () => {
  it('la lecture donne noms, genres et choix, jamais les valeurs ; rien sans la permission de proposer', async () => {
    await ouvrir([], false);
    expect((await lire('element', { projet, reference: 'A-2' })).text).not.toContain('Nom du client');
    await app.call('assistantReading.change', { app: 'claude', projectIds: [projet], classes: [], propose: true, consent: true });
    const { text } = await lire('element', { projet, reference: 'A-2' });
    expect(text).toContain('- Nom du client (texte court)');
    expect(text).toContain('- Taille (nombre)');
    expect(text).toMatch(/- Avis \(un choix : Bon ; Voir Personne \d+\)/);
    for (const absent of ['Héliotrope', 'Durand', 'Ancien', 'Compte rendu long', 'Relecteurs', 'Coût estimé', 'Taille doublée', 'Élément voisin']) expect(text, absent).not.toContain(absent);
  });

  it('chaque genre se remplit ; la personne voit l’avant et l’après, puis accepte', async () => {
    await ouvrir(TOUT);
    const r = await proposer({
      nature: 'modifier',
      reference: 'A-2',
      champs: [
        { nom: 'nom du client', valeur: 'Atelier' },
        { nom: 'Compte rendu long', valeur: 'Ligne 1\nLigne 2' },
        { nom: 'Taille', valeur: '12,5' },
        { nom: 'Coût estimé', valeur: 300 },
        { nom: 'Urgent', valeur: 'Oui' },
        { nom: 'Jour de visite', valeur: '2027-02-01' },
        { nom: 'Avis', valeur: 'bon' },
        { nom: 'Lieux', valeur: 'Sud ; annexe' },
        { nom: 'Relecteurs', valeur: 'mia durand ; Paul Vidal' },
        { nom: 'Page', valeur: 'https://exemple.fr/a' },
      ],
    });
    expect(r).toMatchObject({ isError: false });
    const [p] = await enAttente();
    const voulu = { x_client: 'Atelier', x_note: 'Ligne 1\nLigne 2', x_taille: 12.5, x_cout: 300, x_urgent: true, x_visite: '2027-02-01', x_avis: 'bon', x_lieux: ['sud'], x_relecteurs: ['Mia Durand', 'Paul Vidal'], x_page: 'https://exemple.fr/a' };
    expect(p!.payload.fields).toEqual(voulu);
    expect(p!.expected!.fields!.x_client).toBe('Héliotrope');
    expect((await element('A-2')).fields.x_client).toBe('Héliotrope');
    await app.call('proposals.accept', { id: p!.id });
    expect((await element('A-2')).fields).toMatchObject(voulu);
  });

  it('à la création aussi, avec plusieurs choix', async () => {
    await ouvrir();
    await proposer({ nature: 'creer', type: 'Action', titre: 'Neuve', champs: [{ nom: 'Lieux', valeur: ['Nord', 'Sud ; annexe'] }, { nom: 'Urgent', valeur: false }] });
    expect((await enAttente())[0]!.payload.fields).toMatchObject({ x_lieux: ['nord', 'sud'], x_urgent: false });
  });

  it('une valeur devinée juste ou fausse répond pareil', async () => {
    await ouvrir();
    const juste = await remplir('Nom du client', 'Héliotrope');
    expect(await enAttente()).toEqual([]);
    expect(await remplir('Nom du client', 'Autre')).toEqual(juste);
    // Un choix qui cache un nom : écrit en clair, il répond comme un choix inconnu.
    const inconnu = await remplir('Avis', 'Voir Zoé Kerouac');
    expect(await remplir('Avis', 'Voir Mia Durand')).toEqual(inconnu);
    expect(inconnu.isError).toBe(true);
    const lu = /Voir Personne \d+/.exec((await lire('element', { projet, reference: 'A-2' })).text)![0];
    expect((await remplir('Avis', lu)).isError).toBe(false);
    expect((await enAttente()).at(-1)!.payload.fields).toEqual({ x_avis: 'mia' });
  });

  it('une donnée non ouverte, un calcul, un lien, un choix retiré ou une valeur qui ne va pas : tout le changement est refusé', async () => {
    await ouvrir();
    const cas: [string, unknown][] = [['Compte rendu long', 'x'], ['Relecteurs', 'Paul Vidal'], ['Coût estimé', '3'], ['Taille doublée', '3'], ['Élément voisin', 'A-1'], ['Responsable', 'Paul Vidal'], ['Avis', 'Ancien'], ['Taille', 'grand'], ['Taille', '101'], ['Urgent', 'peut-être'], ['Jour de visite', 'demain'], ['Nom du client', ' '], ['Nom du client', 'x'.repeat(501)], ['Page', 'file://serveur/partage'], ['Licorne', 'x']];
    for (const [nom, valeur] of cas) expect((await remplir(nom, valeur)).isError, `${nom} : ${String(valeur).slice(0, 20)}`).toBe(true);
    const double = await proposer({ nature: 'modifier', reference: 'A-2', titre: 'Autre', champs: [{ nom: 'Taille', valeur: '1' }, { nom: 'taille', valeur: '2' }] });
    expect(double.text).toContain('deux fois');
    expect(await enAttente()).toEqual([]);
  });

  it('une étiquette redevient la donnée dans un texte, jamais dans une adresse web', async () => {
    await ouvrir();
    const qui = /Appeler (Personne \d+)/.exec((await lire('element', { projet, reference: 'A-1' })).text)![1]!;
    expect((await remplir('Page', `https://exemple.fr/?q=${qui}`)).isError).toBe(true);
    expect((await remplir('Nom du client', `Chez ${qui}`)).text).not.toContain('Durand');
    expect((await enAttente())[0]!.payload.fields).toEqual({ x_client: 'Chez Mia Durand' });
  });

  it('un champ à format refuse toute étiquette, quelle que soit la donnée cachée', async () => {
    await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Joindre 06 12 34 56 78', fields: {} });
    await ouvrir();
    const { text } = await lire('elements', { projet });
    const etiquettes = [/Joindre (Téléphone \d+)/, /Appeler (Personne \d+)/].map((r) => r.exec(text)![1]!);
    const [a, b] = [await remplir('Téléphone du site', etiquettes[0]), await remplir('Téléphone du site', etiquettes[1])];
    expect(a).toEqual(b);
    expect(a.isError).toBe(true);
    expect((await remplir('Téléphone du site', '06 11 22 33 44')).isError).toBe(false);
  });

  it('un texte long ou une liste de textes n’est jamais coupé', async () => {
    await ouvrir(TOUT);
    expect((await remplir('Compte rendu long', Array.from({ length: 6 }, () => 'x'.repeat(990)))).isError).toBe(true);
    expect(await enAttente()).toEqual([]);
  });

  it('un choix dépendant vidé se voit avant l’accord ; à la création, un choix qui ne va pas est refusé', async () => {
    const a2 = await element('A-2');
    await app.call('items.update', { id: a2.id, rev: a2.rev, fields: { x_dir: 'a', x_service: 's1' } });
    await ouvrir();
    await remplir('Direction', 'DirB');
    const [p] = await enAttente();
    expect(p!.payload.fields).toEqual({ x_dir: 'b', x_service: null });
    expect(p!.expected!.fields).toEqual({ x_dir: 'a', x_service: 's1' });
    await app.call('proposals.accept', { id: p!.id });
    expect((await element('A-2')).fields.x_service ?? null).toBeNull();
    const creer = (champs: unknown[]) => proposer({ nature: 'creer', type: 'Action', titre: 'Neuve', champs });
    expect((await creer([{ nom: 'Service', valeur: 'S1' }])).isError).toBe(true);
    expect((await creer([{ nom: 'Service', valeur: 'S1' }, { nom: 'Direction', valeur: 'DirA' }])).isError).toBe(false);
  });

  it('un accord d’avant ces champs ne les ouvre pas tant qu’il n’est pas redonné', async () => {
    await ouvrir();
    app.requireSession().db.run('UPDATE provider_reading_access SET propose = 1');
    expect((await app.call('assistantReading.state')).access[0]).toMatchObject({ propose: true, fields: false });
    expect((await lire('element', { projet, reference: 'A-2' })).text).not.toContain('Nom du client');
    expect((await remplir('Taille', '3')).text).toContain('l’accord de la personne');
    expect((await proposer(relier('A-2', 'attend', 'A-1'))).isError).toBe(false);
    await app.call('assistantReading.change', { app: 'claude', projectIds: [projet], classes: [], propose: true, consent: true });
    expect((await remplir('Taille', '3')).isError).toBe(false);
  });
});
