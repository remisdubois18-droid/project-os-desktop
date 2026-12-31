/**
 * IA-ANON, étape 1 (UC-41) — étiquettes et aperçu exact de l'assistant « Projet », prouvés contre un serveur simulé.
 *
 * Moyen d'essai « en ligne » (fiche, piège des essais) : le serveur simulé écoute sur 127.0.0.1, que le produit tient
 * pour « ce poste ». La connexion est donc saisie sous un nom `ia-en-ligne.localhost` (traité par le produit comme hors
 * du poste, `endpoint.ts`), et **l'essai** remplace la fonction `fetch` du processus par une fonction qui résout ce nom
 * vers 127.0.0.1 (transport injecté par l'essai) : le produit ne lit aucune variable d'essai et son code n'est pas
 * modifié pour l'essai.
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';
import { octetsDe } from '../helpers/lire-fichier';

const KEY = 'sk-cle-factice-IAANON-0042';
const PERSON = 'Mia Durand-Vasseur';
const ALIAS = 'M. Durand-Vasseur';
const OTHER = 'Octave Lemaitre';
const EMAIL = 'mia.durand@maison.example';
const PHONE = '04 65 71 55 00';
const AMOUNT_TEXT = '12 500 €';
const BUDGET = 918273;
const ONLINE_HOST = 'ia-en-ligne.localhost';
const SECRETS = [PERSON, ALIAS, 'Durand', OTHER, 'Lemaitre', EMAIL, PHONE, '0465', '12 500', String(BUDGET)];
/** Sans les identifiants et empreintes tirés au hasard (32 caractères hexadécimaux et plus) : « 0465 » peut s'y trouver par hasard. */
const sansHasard = (text: string) => text.replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|[0-9a-f]{32,}/g, '');

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
let directory: string;
let ref: string;
const realFetch = globalThis.fetch;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
  // Transport de l'essai : le nom « en ligne » est résolu vers le serveur simulé local ; tout le reste est inchangé.
  vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => realFetch(typeof input === 'string' ? input.replace(`//${ONLINE_HOST}:`, '//127.0.0.1:') : input, init));
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await server.close();
});

const replyWith = (answer: () => string) => server.set({ mode: 'ok', delayMs: 0, reply: () => JSON.stringify({ answer: answer(), sources: [ref] }) });

beforeEach(async () => {
  server.requests.length = 0;
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  directory = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory, name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  await app.call('people.add', { name: PERSON });
  await app.call('people.merge', { keep: PERSON, absorb: ALIAS, confirmed: true });
  const action = await app.call('items.create', {
    projectId,
    typeKey: 'action',
    title: `Relancer ${PERSON} (${EMAIL}, ${PHONE}) pour ${AMOUNT_TEXT}`,
    fields: { responsable: OTHER, echeance: '2026-12-05' },
  });
  ref = action.ref;
  await app.call('items.create', { projectId, typeKey: 'action', title: `Voir avec ${ALIAS} et ${OTHER}`, fields: {} });
  await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: `Serveurs ${BUDGET}`, fields: { montant_prevu: BUDGET, categorie: 'materiel' } });
  replyWith(() => `Personne 1 doit être relancée (Courriel 1, Téléphone 1) pour Montant A ; Personne 2 suit. Voir [${ref}].`);
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
const onlineBase = () => server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);

async function connect(base: string) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project', 'administration'] });
}

const input = (configId: string, question = `Que doit faire ${PERSON} ?`): AskInput & { assistant: 'project' } => ({
  configId,
  assistant: 'project',
  task: 'project.question',
  projectId,
  perimeter: { typeKeys: ['action', 'ligne_budgetaire'] },
  question,
});

async function askAll(configId: string, question?: string) {
  const preview = await app.call('providers.askPreview', input(configId, question));
  const result = await app.call('providers.ask', { ...input(configId, question), fingerprint: preview.fingerprint });
  return { preview, result, body: chats().at(-1)!.body };
}

const rejected = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

/** Tout le contenu de la base de l'espace, table par table. */
function wholeDatabase(): string {
  const db = app.requireSession().db;
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'");
  return tables.map((t) => `${t.name}:${JSON.stringify(db.all(`SELECT * FROM "${t.name.replace(/"/g, '""')}"`))}`).join('\n');
}

/** Tous les fichiers du dossier d'essai (espace, réglages, journaux), lus octet par octet. */
function wholeDisk(root: string): string {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else out.push(octetsDe(path).toString('utf8'), octetsDe(path).toString('utf16le'));
    }
  };
  walk(root);
  return out.join('\n');
}

describe('connexion en ligne : rien de nominatif ne part', () => {
  it('l’outil de contrôle n’écarte que le hasard : un téléphone resté dans le texte est vu', () => {
    expect(sansHasard('empreinte 2bb0580574f663fda807a8f951963000c0951cdb1391efe5582707046561eaf9')).not.toContain('0465');
    for (const secret of SECRETS) expect(sansHasard(`reste ${secret} ici`)).toContain(secret);
  });

  it('le produit tient la connexion pour « hors du poste »', async () => {
    const c = await connect(onlineBase());
    expect(c.sendsOutside).toBe(true);
    expect(c.destination).toContain('hors du poste');
  });

  it('aucun nom connu, courriel, téléphone ni montant dans le corps reçu ; le corps reçu est celui de l’aperçu', async () => {
    const c = await connect(onlineBase());
    const { preview, result, body } = await askAll(c.id);
    expect(result.run.outcome).toBe('answered');
    expect(body).toBe(preview.request.body);
    for (const secret of SECRETS) expect(sansHasard(body), secret).not.toContain(secret);
    // Aucune requête de clavardage reçue ne porte une donnée masquée.
    for (const r of chats()) for (const secret of SECRETS) expect(sansHasard(r.body), secret).not.toContain(secret);
    const text = (JSON.parse(body) as { messages: { content: string }[] }).messages[1]!.content;
    expect(text).toContain('Relancer Personne 1 (Courriel 1, Téléphone 1) pour Montant A');
    // Même personne (alias de la liste), même étiquette ; la valeur d'un champ « personne » du projet est un nom connu.
    expect(text).toContain('Voir avec Personne 1 et Personne 2');
    expect(text).toContain('Serveurs Montant B');
    expect(text).toContain('Question : Que doit faire Personne 1 ?');
    // Les références citées et les dates ne sont pas masquées.
    expect(text).toContain(`[${ref}]`);
    expect(text).toContain('2026-12-05');
  });

  it('l’aperçu dit ce qui a été remplacé, en nombres, sans valeur', async () => {
    const c = await connect(onlineBase());
    const preview = await app.call('providers.askPreview', input(c.id));
    const notices = preview.notices.join(' ');
    expect(notices).toContain('remplacé par des étiquettes');
    expect(notices).toContain('2 personnes');
    expect(notices).toContain('1 adresse de courriel');
    expect(notices).toContain('1 téléphone');
    expect(notices).toContain('2 montants');
    expect(notices).toContain('ni envoyée ni enregistrée');
    for (const secret of SECRETS) expect(sansHasard(JSON.stringify(preview)), secret).not.toContain(secret);
  });

  it('la réponse affichée et la réponse gardée portent les vrais noms ; la source citée reste vérifiée', async () => {
    const c = await connect(onlineBase());
    const { result } = await askAll(c.id);
    const expected = `${PERSON} doit être relancée (${EMAIL}, ${PHONE}) pour ${AMOUNT_TEXT} ; ${OTHER} suit. Voir [${ref}].`;
    expect(result.answer!.text).toBe(expected);
    expect(result.answer!.sources).toMatchObject([{ ref, verified: true }]);
    const kept = await app.call('providers.answers', { projectId });
    expect(kept).toHaveLength(1);
    expect(kept[0]!.answer!.text).toBe(expected);
    expect(kept[0]!.question).toBe(`Que doit faire ${PERSON} ?`);
  });

  it('une étiquette que le poste n’a pas posée reste telle quelle, avec une mention', async () => {
    const c = await connect(onlineBase());
    replyWith(() => 'Personne 9 décide.');
    const { result } = await askAll(c.id);
    expect(result.answer!.text).toContain('Personne 9 décide.');
    expect(result.answer!.text).toContain('« Personne 9 »');
    expect(result.answer!.text).toContain('laissée telle quelle');
  });

  it('la table de correspondance n’est nulle part : ni table de la base, ni fichier du dossier, ni trace, ni journal', async () => {
    const c = await connect(onlineBase());
    const { result } = await askAll(c.id);
    expect(result.run.outcome).toBe('answered');
    await app.call('providers.askRuns', { projectId });
    const stored = `${wholeDatabase()}\n${wholeDisk(env.root)}`;
    // Témoin : la fouille lit bien les données (le nom est dans la base, la réponse gardée aussi).
    expect(stored).toContain(PERSON);
    expect(stored).toContain('doit être relancée');
    // Aucune étiquette posée par le poste n'est écrite où que ce soit : sans étiquette, aucune correspondance.
    for (const label of ['Personne 1', 'Personne 2', 'Courriel 1', 'Téléphone 1', 'Montant A', 'Montant B']) expect(stored, label).not.toContain(label);
  });

  it('un échec du service ne garde aucune étiquette non plus', async () => {
    const c = await connect(onlineBase());
    const preview = await app.call('providers.askPreview', input(c.id));
    server.set({ mode: 'server-error' });
    const result = await app.call('providers.ask', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(result.run.outcome).toBe('failed');
    const stored = `${wholeDatabase()}\n${wholeDisk(env.root)}`;
    for (const label of ['Personne 1', 'Courriel 1', 'Montant A']) expect(stored, label).not.toContain(label);
  });

  it('étiquettes déterministes : deux aperçus donnent le même texte (au jeton du délimiteur près)', async () => {
    const c = await connect(onlineBase());
    const strip = (body: string) => body.replace(/(donnees|comptages)-[0-9a-f]+/g, '$1-X');
    const a = await app.call('providers.askPreview', input(c.id));
    const b = await app.call('providers.askPreview', input(c.id));
    expect(strip(a.request.body)).toBe(strip(b.request.body));
  });

  it('un nom ajouté à la liste des personnes depuis l’aperçu : l’envoi est refusé, rien ne part en clair', async () => {
    const c = await connect(onlineBase());
    const question = 'Que fait Zoé Ferrand-Inconnue ?';
    const preview = await app.call('providers.askPreview', input(c.id, question));
    expect(preview.request.body).toContain('Zoé Ferrand-Inconnue');
    await app.call('people.add', { name: 'Zoé Ferrand-Inconnue' });
    const before = chats().length;
    const refusal = await rejected(app.call('providers.ask', { ...input(c.id, question), fingerprint: preview.fingerprint }));
    expect(refusal.code).toBe('CONFLICT');
    expect(chats().length).toBe(before);
  });

  it('s’ajoute au réglage d’AP-T15 : « personnes » coché et accordé, la valeur du champ part sous étiquette ; non coché, elle ne part pas', async () => {
    const c = await connect(onlineBase());
    const without = await app.call('providers.askPreview', input(c.id));
    expect(without.request.body).not.toContain('Responsable');
    expect(without.notices.join(' ')).toContain('Données retirées avant l’envoi');
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    const { body } = await askAll(c.id);
    expect(body).toMatch(/Responsable : Personne \d/);
    for (const secret of SECRETS) expect(sansHasard(body), secret).not.toContain(secret);
  });
});

describe('connexion sur ce poste : rien n’est masqué (les données restent sur le poste)', () => {
  it('le corps reçu porte le texte d’origine et l’aperçu ne parle pas d’étiquettes', async () => {
    const c = await connect(server.base.openai);
    expect(c.sendsOutside).toBe(false);
    const { preview, body } = await askAll(c.id);
    expect(body).toBe(preview.request.body);
    expect(body).toContain(PERSON);
    expect(body).toContain(EMAIL);
    expect(preview.notices.join(' ')).not.toContain('étiquettes');
  });
});

describe('assistant « Administration » : sans donnée personnelle dans la question, le corps en ligne est celui du poste', () => {
  it('le corps en ligne est le même que le corps local, au jeton et à l’adresse près (question masquée : voir ia-anon-relance1)', async () => {
    const admin = (configId: string) => ({ configId, assistant: 'administration' as const, task: 'admin.question' as const, question: 'Quels types existent ?' });
    const online = await connect(onlineBase());
    const local = await connect(server.base.openai);
    const a = await app.call('providers.askPreview', admin(online.id) as never);
    const b = await app.call('providers.askPreview', admin(local.id) as never);
    // Seules différences permises : le paramètre « store: false » de l’étape 2 (service OpenAI en ligne), et la réponse au fur et à mesure
    // d’une IA de ce poste (D-1395).
    const strip = (body: string) => body.replace(/donnees-[0-9a-f]+/g, 'donnees-X').replace(',"store":false}', '}').replace(',"stream":true,"stream_options":{"include_usage":true}}', '}');
    expect(a.request.body).toContain(',"store":false}');
    expect(a.request.body).not.toContain('"stream"');
    expect(b.request.body).toContain('"stream":true');
    expect(strip(a.request.body)).toBe(strip(b.request.body));
    expect(a.notices.join(' ')).toContain('Masquage avant l’envoi : aucun nom connu');
  });
});
