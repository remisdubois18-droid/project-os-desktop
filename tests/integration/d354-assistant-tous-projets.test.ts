/**
 * D-354 (US-049, constat AI-02 de l'audit) : assistant « Tous les projets » et recherche par le sens, contre un serveur
 * simulé local (aucun réseau extérieur, aucune clé réelle ; la compatibilité avec un vrai service n'est pas vérifiée ici).
 *
 * - aperçu : état de chaque projet en cours [P-n], éléments à surveiller [E-n], éléments trouvés pour la question [T-n] ;
 * - réponse : sources vérifiées avec leur projet et leur désignation, refus sans source, aucune modification ;
 * - accord : un accord qui ne nomme pas « Tous les projets » refuse la demande avant tout envoi ;
 * - réglage des données : extraits et montants seulement si leurs classes sont cochées ;
 * - jeu d'évaluation : 22 questions écrites comme on les pose, avec l'élément qui y répond ; on mesure la part trouvée
 *   (rappel) parmi les éléments envoyés et parmi les 5 premiers.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { NOTICE_NO_VERIFIED_SOURCE_PORTFOLIO } from '../../src/backend/modules/providers/answer';
import { PORTFOLIO_NO_EXTRACTS, PORTFOLIO_NO_PROJECT } from '../../src/backend/modules/providers/contexts/portfolio';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-PORTF-0042';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let reply: (text: string) => string = () => JSON.stringify({ answer: 'Rien.', sources: [] });

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, reply: (t) => reply(t) });
});
afterAll(async () => {
  await server.close();
});
beforeEach(async () => {
  server.requests.length = 0;
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));

async function connect(assistants: string[] = ['project', 'portfolio']) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}

/** Trois projets d'organisation, écrits comme un chef de projet les écrit. */
async function seed() {
  const p = async (name: string) => (await app.call('projects.create', { name, methodKey: 'builtin.simple' })).id;
  const intranet = await p('Refonte intranet');
  const fibre = await p('Déploiement fibre écoles');
  const messagerie = await p('Migration messagerie');
  const item = (projectId: string, typeKey: string, title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey, title, fields });
  const ids: Record<string, string> = {};
  const add = async (key: string, projectId: string, typeKey: string, title: string, fields: Record<string, string> = {}) => {
    ids[key] = (await item(projectId, typeKey, title, fields)).id;
  };
  await add('maquette', intranet, 'action', 'Relancer le prestataire pour la maquette', { description: 'Le fournisseur n’a toujours pas livré la maquette graphique de la page d’accueil.', echeance: '2026-11-20' });
  await add('formation', intranet, 'action', 'Former les agents à la nouvelle interface', { description: 'Trois sessions d’une demi-journée pour les services.' });
  await add('hebergeur', intranet, 'decision', 'Choisir l’hébergeur du site', { description: 'Comparer l’offre mutualisée et un serveur dédié.' });
  await add('titulaire', intranet, 'risque', 'Retard de livraison du titulaire', { description: 'Le titulaire du marché a déjà décalé deux livrables.' });
  await add('ecole', fibre, 'action', 'Tirer la fibre jusqu’à l’école Jules Ferry', { echeance: '2027-02-10' });
  await add('switchs', fibre, 'action', 'Commander les switchs', { description: 'Bon de commande à signer par la direction avant fin décembre.' });
  await add('travaux', fibre, 'risque', 'Dépassement du budget travaux', { description: 'Le génie civil coûte plus cher que prévu.' });
  await add('boites', messagerie, 'action', 'Reprise des boîtes aux lettres', { description: 'Transfert des données depuis l’ancien serveur Exchange 2013.' });
  await add('mep', messagerie, 'action', 'Mise en production le 15 mars', { description: 'Bascule de tous les comptes un samedi.', echeance: '2027-03-15' });
  await add('licence', messagerie, 'decision', 'Arbitrage sur les licences', { description: 'Licences Exchange Online : plan E1 ou E3.' });
  await add('sauvegarde', messagerie, 'action', 'Vérifier la sauvegarde des courriels', { description: 'Contrôler la conservation des archives pendant dix ans.' });
  // Un commentaire porte l'information : la carte qui le porte doit être retrouvée.
  await app.call('comment.add', { itemId: ids.ecole!, text: 'Le câblage du bâtiment B est prévu en janvier.' });
  return { intranet, fibre, messagerie, ids };
}

const input = (configId: string, question: string, history?: { question: string; answer: string }[]) => ({
  configId,
  assistant: 'portfolio' as const,
  task: 'portfolio.question' as const,
  question,
  ...(history ? { history } : {}),
});
const bodyOf = (preview: { request: { body: string } }) => (JSON.parse(preview.request.body) as { messages: { content: string }[] }).messages.at(-1)!.content;
const foundLines = (body: string) => body.split('\n').filter((l) => l.startsWith('[T-'));

describe('assistant « Tous les projets »', () => {
  it('D-830 : ni un fournisseur de l’annuaire, ni une salle, ni un déroulé trouvés par la recherche ne partent', async () => {
    const { intranet } = await seed();
    const c = await connect();
    await app.call('suppliers.add', { name: 'Maquette Zircon', otherNames: [], contact: 'Zoé Zircon', phone: '01 99 88 77 66', email: '', address: '', notes: '' });
    await app.call('bookings.addThing', { name: 'Salle maquette Zircon', kind: 'room', place: '', count: 1, notes: '' });
    await app.call('runsheet.create', { projectId: intranet, title: 'Bascule de la maquette Zircon', startAt: '2027-01-12T20:00:00.000Z' });
    expect((await app.call('search.run', { query: 'zircon' })).total).toBe(3);
    const preview = await app.call('providers.askPreview', input(c.id, 'Où en est la maquette ?'));
    expect(bodyOf(preview)).toContain('maquette');
    expect(preview.request.body).not.toMatch(/zircon|99 88/i);
  });

  it('aperçu : projets en cours, éléments à surveiller, éléments trouvés ; réponse sourcée qui ouvre projet et élément', async () => {
    const { intranet, fibre, ids } = await seed();
    const c = await connect();
    const q = input(c.id, 'Quels fournisseurs faut-il relancer ?');
    const preview = await app.call('providers.askPreview', q);
    expect(preview.assistant.kind).toBe('portfolio');
    expect(preview.projectId).toBeNull();
    expect(preview.sent.map((s) => s.label)).toEqual(['Projets en cours', 'Éléments à surveiller', 'Éléments trouvés pour la question']);
    const body = bodyOf(preview);
    // D-422 (FUN-N23) : la décision « hébergeur » n'entre plus dans l'avancement.
    const pRef = /\[(P-\d+)\] Projet : Refonte intranet \| avancement : 0 % \(0 terminés sur 2\) \| éléments en retard : 1/.exec(body)![1]!;
    expect(body).toContain('Déploiement fibre écoles');
    // La maquette (échéance passée) est à surveiller : en retard.
    expect(body).toMatch(/\[E-\d+\] Projet : Refonte intranet \| A-\d+ \| Relancer le prestataire pour la maquette \| en retard/);
    // Trouvée aussi pour la question (« fournisseurs » → prestataire, fournisseur…), avec son état et son échéance.
    const found = foundLines(body);
    expect(found[0]).toMatch(/Relancer le prestataire pour la maquette \| état : À faire \| échéance : 2026-11-20/);
    // Sans la classe « Textes longs », aucun extrait ne part, et l'aperçu le dit.
    expect(body).not.toContain('maquette graphique');
    expect(preview.notices).toContain(PORTFOLIO_NO_EXTRACTS);
    expect(chats()).toHaveLength(0);

    const tRef = /^\[(T-\d+)\]/.exec(found[0]!)![1]!;
    reply = () => JSON.stringify({ answer: `Il faut relancer le prestataire de la maquette [${tRef}] ; voir aussi [${pRef}]. [Z-9] n’existe pas.`, sources: [tRef, pRef, 'Z-9'] });
    const r = await app.call('providers.ask', { ...q, fingerprint: preview.fingerprint });
    expect(chats().at(-1)!.body).toBe(preview.request.body);
    const byRef = new Map(r.answer!.sources.map((s) => [s.ref, s]));
    expect(byRef.get(tRef)).toEqual({ ref: tRef, verified: true, itemId: ids.maquette, projectId: intranet, label: expect.stringMatching(/^Refonte intranet · A-\d+ Relancer le prestataire pour la maquette$/) });
    expect(byRef.get(pRef)).toEqual({ ref: pRef, verified: true, itemId: null, projectId: intranet, label: 'Refonte intranet' });
    expect(byRef.get('Z-9')).toEqual({ ref: 'Z-9', verified: false, itemId: null });
    expect(r.proposals).toEqual([]);
    expect(r.run).toMatchObject({ assistant: 'portfolio', task: 'portfolio.question', projectId: null, outcome: 'answered', classes: [] });
    // Réponse gardée sur ce poste, sans projet, avec ses sources.
    const kept = (await app.call('providers.answers', undefined)).find((a) => a.runId === r.run.id)!;
    expect(kept).toMatchObject({ assistant: 'portfolio', projectId: null, masked: false, question: q.question });
    expect(kept.answer!.sources.find((s) => s.ref === pRef)).toMatchObject({ projectId: intranet });
    // Rien n'a été modifié.
    expect((await app.call('items.list', { projectId: fibre })).length).toBe(3);
  });

  it('réponse sans source vérifiée : mention dite ; conversation : la suite part avec l’échange précédent', async () => {
    await seed();
    const c = await connect();
    reply = () => JSON.stringify({ answer: 'Je pense que tout va bien.', sources: [] });
    const q1 = input(c.id, 'Tout va bien ?');
    const p1 = await app.call('providers.askPreview', q1);
    const a1 = await app.call('providers.ask', { ...q1, fingerprint: p1.fingerprint });
    expect(a1.answer!.notices).toContain(NOTICE_NO_VERIFIED_SOURCE_PORTFOLIO);
    const q2 = input(c.id, 'Et la fibre ?', [{ question: q1.question, answer: a1.answer!.text }]);
    const body = bodyOf(await app.call('providers.askPreview', q2));
    expect(body).toContain('Question précédente : Tout va bien ?');
    expect(body.indexOf('</donnees-')).toBeLessThan(body.indexOf('<echanges-'));
  });

  it('accord : une connexion qui ne nomme pas « Tous les projets » est refusée avant tout envoi', async () => {
    await seed();
    const c = await connect(['project']);
    await expect(app.call('providers.askPreview', input(c.id, 'Où en sont mes projets ?'))).rejects.toThrow(/L’assistant n’est pas nommé par l’accord/);
    expect(chats()).toHaveLength(0);
  });

  it('aucun projet en cours : refus clair, rien n’est envoyé', async () => {
    const c = await connect();
    await expect(app.call('providers.askPreview', input(c.id, 'Où en sont mes projets ?'))).rejects.toThrow(PORTFOLIO_NO_PROJECT);
  });

  it('réglage des données : extraits avec « Textes longs », montants avec « Montants » ; le réglage changé depuis l’aperçu refuse l’envoi', async () => {
    await seed();
    const c = await connect();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.long-text'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.long-text'], consent: true });
    const q = input(c.id, 'Qui doit signer le bon de commande ?');
    const preview = await app.call('providers.askPreview', q);
    const body = bodyOf(preview);
    expect(foundLines(body).join('\n')).toMatch(/Commander les switchs .*extrait : .*signer par la direction/);
    expect(preview.notices).not.toContain(PORTFOLIO_NO_EXTRACTS);
    // Le réglage change entre l'aperçu et l'envoi : rien ne part.
    await app.call('assistantSettings.setDataClasses', { classes: [] });
    await expect(app.call('providers.ask', { ...q, fingerprint: preview.fingerprint })).rejects.toThrow(/ont changé depuis l’aperçu/);
    expect(chats()).toHaveLength(0);
  });

  it('extraits : jamais un commentaire ni un responsable, même avec « Textes longs »', async () => {
    const { ids } = await seed();
    await app.call('people.add', { name: 'Paul Granier' });
    await app.call('items.update', { id: ids.formation!, rev: (await app.call('items.get', { id: ids.formation! })).rev, fields: { responsable: 'Paul Granier' } });
    const c = await connect();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.long-text'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.long-text'], consent: true });
    const cablage = foundLines(bodyOf(await app.call('providers.askPreview', input(c.id, 'Quand est prévu le câblage ?'))));
    expect(cablage.join('\n')).toContain('Tirer la fibre');
    expect(cablage.join('\n')).not.toContain('bâtiment B');
    const granier = bodyOf(await app.call('providers.askPreview', input(c.id, 'Que fait Granier ?')));
    expect(foundLines(granier).join('\n')).toContain('Former les agents');
    expect(foundLines(granier).join('\n')).not.toContain('Paul Granier');
  });

  it('connexion accordée à « Tous les projets » seul : accord par classe possible ; « Personnes » cochée ne la bloque pas', async () => {
    await seed();
    const c = await connect(['portfolio']);
    await app.call('assistantSettings.setDataClasses', { classes: ['project.long-text', 'project.people'] });
    // « Personnes » ne concerne pas cet assistant : aucune donnée de personne ne part, la demande passe sans cet accord.
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.long-text'], consent: true });
    const preview = await app.call('providers.askPreview', input(c.id, 'Qui doit signer le bon de commande ?'));
    expect(foundLines(bodyOf(preview)).join('\n')).toMatch(/extrait : .*signer par la direction/);
    const r = await app.call('providers.ask', { ...input(c.id, 'Qui doit signer le bon de commande ?'), fingerprint: preview.fingerprint });
    expect(r.run.classes).toEqual(['project.long-text']);
  });

  it('une classe cochée que l’accord de la connexion ne couvre pas refuse la demande', async () => {
    await seed();
    const c = await connect();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.amounts'] });
    await expect(app.call('providers.askPreview', input(c.id, 'Budget ?'))).rejects.toThrow();
    expect(chats()).toHaveLength(0);
  });
});

/**
 * Jeu d'évaluation de la recherche par le sens : la question telle qu'on la pose, et la clé de l'élément qui y répond.
 * Les mots de la question ne sont souvent pas ceux de l'élément (« fournisseurs » / « prestataire », « bascule » / « mise
 * en production », « câblage » dans un commentaire).
 */
export const EVALUATION: readonly { question: string; expected: string }[] = [
  { question: 'Où en est la formation des utilisateurs ?', expected: 'formation' },
  { question: 'Quels fournisseurs faut-il relancer ?', expected: 'maquette' },
  { question: 'Y a-t-il un problème de coût sur les travaux ?', expected: 'travaux' },
  { question: 'Quand a lieu la bascule de la messagerie ?', expected: 'mep' },
  { question: 'Qui doit signer le bon de commande ?', expected: 'switchs' },
  { question: 'Quel hébergeur a été choisi ?', expected: 'hebergeur' },
  { question: 'Où en est la reprise des données ?', expected: 'boites' },
  { question: 'Les écoles sont-elles raccordées ?', expected: 'ecole' },
  { question: 'Quels sont les risques de retard de livraison ?', expected: 'titulaire' },
  { question: 'Qu’a-t-on décidé pour les licences ?', expected: 'licence' },
  { question: 'Le serveur de messagerie est-il migré ?', expected: 'boites' },
  { question: 'Quelles maquettes attendons-nous encore ?', expected: 'maquette' },
  { question: 'Point sur le déploiement de la fibre', expected: 'ecole' },
  { question: 'Qui forme les agents ?', expected: 'formation' },
  { question: 'Le titulaire du marché est-il en retard ?', expected: 'titulaire' },
  { question: 'Exchange Online : quel plan ?', expected: 'licence' },
  { question: 'Quelle est la date de mise en service de la messagerie ?', expected: 'mep' },
  { question: 'Les switchs sont-ils commandés ?', expected: 'switchs' },
  { question: 'Est-ce que le budget des travaux dérape ?', expected: 'travaux' },
  { question: 'Quand est prévu le câblage ?', expected: 'ecole' },
  { question: 'Les archives des courriels sont-elles conservées ?', expected: 'sauvegarde' },
  { question: 'Faut-il un serveur dédié pour le site ?', expected: 'hebergeur' },
];

describe('jeu d’évaluation de la recherche par le sens', () => {
  it('l’élément qui répond est envoyé pour au moins 95 % des questions, et parmi les 5 premiers pour au moins 85 %', async () => {
    const { ids } = await seed();
    const c = await connect();
    const titles = new Map<string, string>();
    for (const [key, id] of Object.entries(ids)) titles.set(key, (await app.call('items.get', { id })).title);
    let sent = 0;
    let top5 = 0;
    const missed: string[] = [];
    for (const e of EVALUATION) {
      const found = foundLines(bodyOf(await app.call('providers.askPreview', input(c.id, e.question))));
      const at = found.findIndex((l) => l.includes(titles.get(e.expected)!));
      if (at >= 0) sent++;
      else missed.push(e.question);
      if (at >= 0 && at < 5) top5++;
    }
    const n = EVALUATION.length;
    // Témoin : la recherche plein texte seule, la question tapée telle quelle (tous les mots doivent se trouver).
    let literal = 0;
    for (const e of EVALUATION) {
      const hits = await app.call('search.run', { query: e.question }).catch(() => ({ hits: [] as { itemId: string | null }[] }));
      if (hits.hits.some((h) => h.itemId === ids[e.expected])) literal++;
    }
    if (process.env.D354_MESURE) writeFileSync(process.env.D354_MESURE, JSON.stringify({ n, sent, top5, literal }));
    expect(literal).toBeLessThan(sent);
    expect(missed, `non trouvées : ${missed.join(' | ')}`).toEqual([]);
    expect(sent / n).toBeGreaterThanOrEqual(0.95);
    expect(top5 / n).toBeGreaterThanOrEqual(0.85);
  });
});
