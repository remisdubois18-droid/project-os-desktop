/**
 * D-1140 à D-1142 : Claude et ChatGPT proposent des changements, la personne décide. Vraies demandes HTTP sur l'adresse locale. Non essayé ici : les
 * applications Claude et ChatGPT elles-mêmes.
 */
import { request } from 'node:http';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Proposal } from '../../src/core/contracts/entities';
import { hybride_1_0_0 as hybride } from '../../src/core/methods/library/hybride-1.0.0';
import type { DataClassKey } from '../../src/core/providers/data-classes';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let paie: string;
let site: string;
let code: string;
const TOUT: DataClassKey[] = ['project.long-text', 'project.people', 'project.amounts'];

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride });
  for (const name of ['Mia Durand', 'Paul Vidal', 'Zoé Kerouac']) await app.call('people.add', { name });
  const projet = async (name: string, c: string) => (await app.call('projects.create', { name, code: c, methodKey: hybride.key, methodVersion: hybride.version })).id;
  paie = await projet('Nouvelle paie', 'PAIE');
  site = await projet('Site ZXQ', 'SITE');
  await app.call('items.create', { projectId: paie, typeKey: 'action', title: 'Appeler Mia Durand', fields: { description: 'Secret héliotrope', responsable: 'Mia Durand', echeance: '2026-12-10' } });
  await app.call('items.create', { projectId: paie, typeKey: 'action', title: 'Relire', fields: { responsable: 'Paul Vidal' } });
  await app.call('items.create', { projectId: site, typeKey: 'action', title: 'Voir Zoé Kerouac', fields: {} });
});
afterEach(() => env.cleanup());

async function ouvrir(classes: DataClassKey[] = [], propose = true, projectIds = [paie]): Promise<void> {
  await app.call('assistantReading.open', { app: 'claude', projectIds, classes, propose, consent: true });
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
const repere = async () => /Repère pour « proposer » : ([0-9a-f]{8})/.exec((await lire('projets')).text)![1]!;
const proposer = async (changements: unknown[], projet = paie) => lire('proposer', { projet, repere: await repere(), changements });
const enAttente = (projectId = paie) => app.call('proposals.list', { projectId, status: ['pending'] });
const elements = (projectId = paie) => app.call('items.list', { projectId });
const element = async (ref: string) => (await elements()).find((i) => i.ref === ref)!;
const base = () => app.requireSession().db;

describe('permission', () => {
  it('coupée par défaut : la lecture reste la même et proposer est refusé', async () => {
    await ouvrir([], false);
    expect((await app.call('assistantReading.state')).access[0]!.propose).toBe(false);
    expect((await lire('projets')).text).not.toContain('Repère');
    const r = await lire('proposer', { projet: paie, repere: 'x', changements: [{ nature: 'creer', type: 'Action', titre: 'Essai' }] });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('n’a pas permis');
    expect(await enAttente()).toEqual([]);
  });

  it('un choix refait sans la permission la retire', async () => {
    await ouvrir();
    await app.call('assistantReading.change', { app: 'claude', projectIds: [paie], classes: [], consent: true });
    expect((await lire('proposer', { projet: paie, repere: 'x', changements: [{ nature: 'creer', type: 'Action', titre: 'Essai' }] })).text).toContain('n’a pas permis');
  });

  it('un projet fermé à l’application, interdit aux IA ou inconnu répond pareil', async () => {
    await ouvrir();
    const inconnu = await proposer([{ nature: 'creer', type: 'Action', titre: 'A' }], 'inconnu');
    expect(await proposer([{ nature: 'creer', type: 'Action', titre: 'A' }], site)).toEqual(inconnu);
    expect(inconnu.isError).toBe(true);
    const r = await repere();
    base().run("INSERT INTO provider_project_rules (project_id, online_forbidden, updated_at, updated_by) VALUES (?, 1, '2026-01-01', 'x')", paie);
    expect(await lire('proposer', { projet: paie, repere: r, changements: [{ nature: 'creer', type: 'Action', titre: 'A' }] })).toEqual(inconnu);
    expect(await enAttente()).toEqual([]);
  });
});

describe('rien n’entre dans le projet avant l’accord (D-1141)', () => {
  it('déposer n’écrit ni élément, ni proposition du projet, ni Journal', async () => {
    await ouvrir();
    const avant = JSON.stringify(await elements());
    const n = () => ['items', 'proposals', 'events', 'links'].map((t) => base().get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n);
    const r0 = await repere();
    const comptes = n();
    const r = await lire('proposer', { projet: paie, repere: r0, changements: [{ nature: 'creer', type: 'Action', titre: 'Préparer le bilan', echeance: '2027-01-15', pourquoi: 'Demandé.' }, { nature: 'modifier', reference: 'A-2', titre: 'Relire le bilan' }, { nature: 'etat', reference: 'A-2', etat: (await etats('A-2'))[0] }] });
    expect(r).toMatchObject({ isError: false, text: expect.stringContaining('3 changements reçus') });
    expect(n()).toEqual(comptes);
    expect(JSON.stringify(await elements())).toBe(avant);
    const p = await enAttente();
    expect(p.map((x) => [x.kind, x.onlyHere, x.sourceKind, x.stale])).toEqual([['create', true, 'ai', false], ['update', true, 'ai', false], ['transition', true, 'ai', false]]);
    expect((await app.call('assistantReading.state')).waiting).toEqual([{ projectId: paie, count: 3 }]);
  });

  it('accepter applique chacune, avec sa trace ; refuser n’écrit rien dans le projet', async () => {
    await ouvrir();
    const etat = (await etats('A-2'))[0]!;
    await proposer([{ nature: 'creer', type: 'action', titre: 'Préparer le bilan', echeance: '2027-01-15', pourquoi: 'Demandé.' }, { nature: 'modifier', reference: 'a-2', titre: 'Relire le bilan', echeance: '2027-01-20' }, { nature: 'etat', reference: 'A-2', etat }, { nature: 'creer', type: 'Action', titre: 'Inutile' }]);
    const [cree, modifie, passe, inutile] = await enAttente();
    const fait = await app.call('proposals.accept', { id: cree!.id });
    expect(fait.item).toMatchObject({ title: 'Préparer le bilan', fields: { echeance: '2027-01-15' }, origin: { kind: 'proposal', sourceKind: 'ai' } });
    expect(fait.proposal).toMatchObject({ status: 'accepted', sourceLabel: 'Application Claude', sourceExcerpt: 'Proposé depuis l’application Claude : Demandé.' });
    await app.call('proposals.accept', { id: modifie!.id });
    // Un autre changement du même élément ne périme pas celui-ci.
    await app.call('proposals.accept', { id: passe!.id, note: 'Vu' });
    const a2 = await element('A-2');
    expect(a2).toMatchObject({ title: 'Relire le bilan', fields: { echeance: '2027-01-20' } });
    const evenements = base().get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    expect(await app.call('proposals.reject', { id: inutile!.id, note: 'Non' })).toMatchObject({ status: 'rejected', decisionNote: 'Non' });
    expect(base().get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(evenements);
    expect(await enAttente()).toEqual([]);
    for (const p of [cree!, inutile!]) await expect(app.call('proposals.accept', { id: p.id })).rejects.toMatchObject({ code: p === cree ? 'NOT_FOUND' : 'CONFLICT' });
    expect((await app.call('proposals.list', { projectId: paie })).map((p) => p.status).sort()).toEqual(['accepted', 'accepted', 'accepted', 'rejected']);
  });

  it('ce qui a changé depuis périme la proposition ; elle ne s’accepte plus et reste refusable', async () => {
    await ouvrir();
    await proposer([{ nature: 'modifier', reference: 'A-2', titre: 'Relire tout' }]);
    const a2 = await element('A-2');
    await app.call('items.update', { id: a2.id, rev: a2.rev, title: 'Relire demain' });
    const [p] = await enAttente();
    expect(p!.stale).toBe(true);
    await expect(app.call('proposals.accept', { id: p!.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await element('A-2')).title).toBe('Relire demain');
    expect(await enAttente()).toHaveLength(1);
    await app.call('proposals.reject', { id: p!.id });
  });

  it('une acceptation qui échoue garde la proposition en attente', async () => {
    await ouvrir();
    await proposer([{ nature: 'creer', type: 'Action', titre: 'Essai' }]);
    const [p] = await enAttente();
    await expect(app.call('proposals.accept', { id: p!.id, overrides: { fields: { inconnu: 'x' } } })).rejects.toThrow();
    expect(await enAttente()).toHaveLength(1);
    expect(base().get<{ n: number }>('SELECT COUNT(*) AS n FROM proposals')!.n).toBe(0);
  });

  it('élément ou projet effacé définitivement : ses propositions partent', async () => {
    await ouvrir([], true, [paie, site]);
    await proposer([{ nature: 'modifier', reference: 'A-2', titre: 'Relire tout' }]);
    await proposer([{ nature: 'creer', type: 'Action', titre: 'Essai' }], site);
    const a2 = await element('A-2');
    await app.call('items.delete', { id: a2.id, rev: a2.rev });
    await app.call('trash.purge', { projectId: paie, targets: [{ kind: 'item', id: a2.id }] });
    expect(await enAttente()).toEqual([]);
    const p = (await app.call('projects.get', { id: site })).project;
    await app.call('projects.delete', { id: site, rev: p.rev });
    await app.call('trash.purgeProject', { projectId: site, confirmName: p.name });
    expect(base().all('SELECT id FROM provider_reading_proposals')).toEqual([]);
  });
});

describe('l’application n’apprend rien (D-1142)', () => {
  const muette = (t: string) => {
    for (const cache of ['Mia', 'Durand', 'Vidal', 'Kerouac', 'héliotrope', 'ZXQ']) expect(t, cache).not.toContain(cache);
  };

  it('une étiquette redevient le vrai nom pour la personne seule', async () => {
    await ouvrir();
    const lu = (await lire('element', { projet: paie, reference: 'A-1' })).text;
    const etiquette = /Appeler (Personne \d+)/.exec(lu)![1]!;
    const r = await proposer([{ nature: 'creer', type: 'Action', titre: `Rappeler ${etiquette}` }]);
    muette(r.text);
    expect((await enAttente())[0]!.payload.title).toBe('Rappeler Mia Durand');
  });

  it('une étiquette lue dans un autre projet, ou inventée, est refusée', async () => {
    await ouvrir([], true, [paie, site]);
    const lu = (await lire('elements', { projet: site })).text;
    const etiquette = /Voir (Personne \d+)/.exec(lu)![1]!;
    const r = await proposer([{ nature: 'creer', type: 'Action', titre: `Rappeler ${etiquette}` }, { nature: 'creer', type: 'Action', titre: 'Voir Personne 99' }]);
    expect(r.isError).toBe(true);
    muette(r.text);
    expect(await enAttente()).toEqual([]);
  });

  it('deviner juste ou faux répond pareil', async () => {
    await ouvrir();
    const juste = await proposer([{ nature: 'modifier', reference: 'A-1', titre: 'Appeler Mia Durand' }]);
    expect(await enAttente()).toEqual([]);
    const faux = await proposer([{ nature: 'modifier', reference: 'A-1', titre: 'Appeler Paul Vidal' }]);
    expect(juste).toEqual(faux);
    const connu = await proposer([{ nature: 'modifier', reference: 'A-1', responsable: 'Mia Durand' }]);
    expect(connu).toEqual(await proposer([{ nature: 'modifier', reference: 'A-1', responsable: 'Personne Inconnue' }]));
    expect(connu.isError).toBe(true);
  });

  it('deviner juste ou faux répond pareil dans un projet clôturé, et une demande sans effet compte dans la limite du jour', async () => {
    await ouvrir();
    const essai = (titre: string) => proposer([{ nature: 'modifier', reference: 'A-1', titre }]);
    for (let i = 0; i < 5; i += 1) await proposer(Array.from({ length: 10 }, () => ({ nature: 'modifier', reference: 'A-1', titre: 'Appeler Mia Durand' })));
    expect(await enAttente()).toEqual([]);
    expect(await essai('Appeler Mia Durand')).toMatchObject({ isError: true, text: expect.stringContaining('50 au plus par jour') });
    const { rev } = (await app.call('projects.get', { id: paie })).project;
    await app.call('projects.close', { id: paie, rev, kind: 'derogation', comment: 'Fin' });
    expect(await essai('Appeler Mia Durand')).toEqual(await essai('Appeler Paul Vidal'));
  });

  it('deviner juste ou faux répond pareil dans un projet prêté', async () => {
    await ouvrir();
    base().run("INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, opened_at) VALUES ('relais-1', ?, 'gave', 'lend', 'open', 'offre-1', '2024-02-01T00:00:00.000Z')", paie);
    const essai = (titre: string) => proposer([{ nature: 'modifier', reference: 'A-1', titre }]);
    const juste = await essai('Appeler Mia Durand');
    expect(juste).toMatchObject({ isError: true, text: expect.stringContaining('ne peut pas recevoir') });
    expect(await essai('Appeler Paul Vidal')).toEqual(juste);
  });

  it('une étiquette ne dit pas qui est dans un champ fermé : seule celle lue dans ce projet revient', async () => {
    // Paul Vidal est responsable dans « Nouvelle paie », ce que la lecture ne montre pas.
    await app.call('items.create', { projectId: site, typeKey: 'action', title: 'Prévenir Paul Vidal', fields: {} });
    await ouvrir([], true, [paie, site]);
    const lu = (await lire('elements', { projet: site })).text;
    await lire('elements', { projet: paie });
    const [paul, zoe] = [/Prévenir (Personne \d+)/, /Voir (Personne \d+)/].map((r) => r.exec(lu)![1]!);
    const essai = async (qui: string) => (await proposer([{ nature: 'creer', type: 'Action', titre: `Voir ${qui}` }])).text.replace(qui, 'X');
    expect(await essai(paul!)).toBe(await essai(zoe!));
    expect(await enAttente()).toEqual([]);
  });

  it('un responsable caché par un mot toujours masqué répond comme un inconnu ; son étiquette, elle, le désigne', async () => {
    await app.call('items.create', { projectId: paie, typeKey: 'action', title: 'Trier', fields: { responsable: 'Zoé Kerouac' } });
    await app.call('assistantSettings.setProjectRules', { projectId: paie, onlineForbidden: false, alwaysPreview: false, words: ['Kerouac'] });
    await ouvrir(TOUT);
    const etiquette = /Responsable : (\S+ \d+)/.exec((await lire('element', { projet: paie, reference: 'A-3' })).text)![1]!;
    const essai = (responsable: string) => proposer([{ nature: 'modifier', reference: 'A-2', responsable }]);
    const inconnu = await essai('Personne Inconnue');
    expect(await essai('Zoé Kerouac')).toEqual(inconnu);
    expect(inconnu.isError).toBe(true);
    // Une étiquette et une devinette mêlées ne confirment pas le prénom.
    await app.call('items.create', { projectId: paie, typeKey: 'action', title: 'Dossier Kerouac', fields: {} });
    const mot = /Dossier (\S+ \d+)/.exec((await lire('element', { projet: paie, reference: 'A-4' })).text)![1]!;
    expect(await essai(`Zoé ${mot}`)).toEqual(inconnu);
    expect((await essai(etiquette)).isError).toBe(false);
    expect((await enAttente())[0]!.payload.fields).toEqual({ responsable: 'Zoé Kerouac' });
  });

  it('un titre trop long est refusé, jamais coupé ; la longueur d’une donnée cachée ne se mesure pas', async () => {
    await ouvrir();
    const lu = (await lire('element', { projet: paie, reference: 'A-1' })).text;
    const etiquette = /Appeler (Personne \d+)/.exec(lu)![1]!;
    expect((await proposer([{ nature: 'creer', type: 'Action', titre: `${'x'.repeat(200 - etiquette.length)} ${etiquette}` }])).text).toContain('dépasse 200 signes');
    // Au-delà de ce qu'un titre peut contenir une fois le nom remis : reçu, étiquettes gardées.
    const long = Array.from({ length: 18 }, () => etiquette).join(' ');
    expect((await proposer([{ nature: 'creer', type: 'Action', titre: long.slice(0, 200) }])).isError).toBe(false);
    expect(await enAttente()).toHaveLength(1);
  });

  it('les mots « Personne 1 » écrits dans un projet ne deviennent pas un nom', async () => {
    await app.call('items.create', { projectId: paie, typeKey: 'action', title: 'Rôle Personne 1', fields: {} });
    await ouvrir();
    await lire('elements', { projet: paie });
    expect((await proposer([{ nature: 'modifier', reference: 'A-3', titre: 'Rôles Personne 1' }])).isError).toBe(true);
  });

  it('sans la lecture des textes longs, la description ne se remplace pas ; avec elle, oui', async () => {
    await ouvrir();
    expect((await proposer([{ nature: 'modifier', reference: 'A-1', description: 'Nouveau texte' }])).isError).toBe(true);
    await app.call('assistantReading.change', { app: 'claude', projectIds: [paie], classes: TOUT, propose: true, consent: true });
    expect((await proposer([{ nature: 'modifier', reference: 'A-1', description: 'Nouveau texte', responsable: 'paul vidal' }])).isError).toBe(false);
    expect((await enAttente())[0]!.payload.fields).toEqual({ description: 'Nouveau texte', responsable: 'Paul Vidal' });
    // Dans la liste des personnes, mais jamais nommée dans ce projet.
    expect((await proposer([{ nature: 'modifier', reference: 'A-1', responsable: 'Zoé Kerouac' }])).text).toContain('n’est pas nommé dans ce projet');
  });

  it('un repère d’avant la réouverture est refusé : les étiquettes ont recommencé à 1', async () => {
    await ouvrir();
    const ancien = await repere();
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    await expect.poll(async () => (await app.call('assistantReading.state')).door).toBe('on');
    const r = await lire('proposer', { projet: paie, repere: ancien, changements: [{ nature: 'creer', type: 'Action', titre: 'Voir Personne 1' }] });
    expect(r).toMatchObject({ isError: true, text: expect.stringContaining('repère') });
    expect(await repere()).not.toBe(ancien);
  });
});

describe('bornes', () => {
  it('réunion, document, date lointaine, état impossible, champ calculé ou demande vide : refusés un par un', async () => {
    await ouvrir(TOUT);
    const reunion = await app.call('items.create', { projectId: paie, typeKey: 'reunion', title: 'Entretien', fields: { date_reunion: '2027-01-11' } });
    const r = await proposer([
      { nature: 'creer', type: 'Réunion', titre: 'Point' },
      { nature: 'modifier', reference: reunion.ref, titre: 'Autre' },
      { nature: 'modifier', reference: 'A-2', echeance: '2126-01-01' },
      { nature: 'etat', reference: 'A-2', etat: 'Licorne' },
      { nature: 'modifier', reference: 'A-2' },
      { nature: 'creer', type: 'Action' },
      { nature: 'creer', type: 'Action', titre: 'Bon' },
    ]);
    expect(r.text).toContain('1 changement reçu');
    expect(r.text.match(/^- n° \d/gm)).toHaveLength(6);
    expect(await enAttente()).toHaveLength(1);
  });

  it('la même demande n’est gardée qu’une fois, et le nombre par jour est borné, doublons compris', async () => {
    await ouvrir();
    for (let i = 0; i < 2; i += 1) await proposer([{ nature: 'creer', type: 'Action', titre: 'Bon', pourquoi: `Raison ${i}` }]);
    expect(await enAttente()).toHaveLength(1);
    const r = await repere();
    for (let lot = 0; lot < 4; lot += 1) await lire('proposer', { projet: paie, repere: r, changements: Array.from({ length: 10 }, (_, i) => ({ nature: 'creer', type: 'Action', titre: `N ${lot}-${i}` })) });
    expect((await proposer(Array.from({ length: 9 }, () => ({ nature: 'creer', type: 'Action', titre: 'De trop' })))).text).toContain('50 au plus par jour');
    await proposer(Array.from({ length: 8 }, () => ({ nature: 'creer', type: 'Action', titre: 'N 0-0' })));
    expect(await enAttente()).toHaveLength(41);
    expect((await proposer([{ nature: 'creer', type: 'Action', titre: 'De trop' }])).text).toContain('50 au plus par jour');
  });

  it('une demande mal formée est refusée sans rien citer ; onze changements aussi', async () => {
    await ouvrir();
    expect(await lire('proposer', { projet: paie, repere: 'x', changements: [{ nature: 'supprimer', reference: 'A-1' }] })).toEqual({ isError: true, text: 'Demande refusée : vérifiez « nature ». 10 changements au plus par appel.' });
    expect((await proposer(Array.from({ length: 11 }, () => ({ nature: 'creer', type: 'Action', titre: 'x' })))).isError).toBe(true);
  });

  it('un projet clôturé ne reçoit rien ; ce qui attendait se refuse encore', async () => {
    await ouvrir();
    await proposer([{ nature: 'creer', type: 'Action', titre: 'Avant' }]);
    const { rev } = (await app.call('projects.get', { id: paie })).project;
    await app.call('projects.close', { id: paie, rev, kind: 'derogation', comment: 'Fin' });
    expect((await proposer([{ nature: 'creer', type: 'Action', titre: 'x' }])).isError).toBe(true);
    const [p] = await enAttente();
    await expect(app.call('proposals.accept', { id: p!.id })).rejects.toThrow();
    await app.call('proposals.reject', { id: p!.id });
    expect(await enAttente()).toEqual([]);
  });

  it('chaque dépôt est inscrit, sans contenu ; sans trace possible, rien n’est gardé', async () => {
    await ouvrir();
    await proposer([{ nature: 'creer', type: 'Action', titre: 'Bon mot QVX' }]);
    expect((await app.call('assistantReading.reads'))[0]).toMatchObject({ app: 'claude', tool: 'proposer', items: 1, outcome: 'read', projects: [{ id: paie }] });
    expect(JSON.stringify(base().all('SELECT * FROM provider_reading_log'))).not.toContain('QVX');
    const r = await repere();
    base().exec('ALTER TABLE provider_reading_log RENAME TO ailleurs');
    expect((await lire('proposer', { projet: paie, repere: r, changements: [{ nature: 'creer', type: 'Action', titre: 'Sans trace' }] })).isError).toBe(true);
    expect((await enAttente()).map((p: Proposal) => p.payload.title)).toEqual(['Bon mot QVX']);
  });
});

/** États donnés par la lecture d'un élément. */
async function etats(reference: string): Promise<string[]> {
  return /États possibles ensuite : (.*)/.exec((await lire('element', { projet: paie, reference })).text)![1]!.split(', ');
}
