/**
 * Accord d'une connexion pour la classe « Montants » : le texte de cette classe a été précisé, l'accord est donc à redonner
 * à l'ouverture d'un espace d'avant. Les autres classes gardent leur accord. Et, demande réelle à l'appui (serveur simulé),
 * chaque nombre joint à une demande est un champ que ce texte nomme.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { dataClass, type DataClassKey } from '../../src/core/providers/data-classes';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-ACCORD-QXZW-0042';
const LONG = 'Fond du dossier 7741-LONG';
const MIGRATION = 'providers.0012_accord_montants_precise';

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
let directory: string;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, reply: () => JSON.stringify({ answer: 'Réponse de test.', sources: [] }) });
});
afterAll(async () => {
  await server.close();
});
beforeEach(async () => {
  server.requests.length = 0;
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  directory = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.phases' })).id;
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));

async function connect(classes: DataClassKey[], assistants: string[] = ['project', 'portfolio']): Promise<string> {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
  await app.call('assistantSettings.setDataClasses', { classes });
  await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes, consent: true });
  return c.id;
}

const input = (configId: string, typeKeys: string[]): AskInput => ({ configId, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys }, question: 'Où en est le projet ?' });

/** Espace tel qu'il était avant la mise à jour du texte : la migration n'y a pas encore eu lieu. */
async function reopenAsBefore() {
  app.requireSession().db.run('DELETE FROM _migrations WHERE id = ?', MIGRATION);
  await app.call('workspace.close', undefined);
  await app.call('workspace.open', { directory });
}

describe('accord « Montants » à redonner', () => {
  it('montants et textes longs accordés avant : les montants sont redemandés, les textes longs gardés, rien ne part entre-temps', async () => {
    await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 918273 } });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Action alpha', fields: { description: LONG } });
    const id = await connect(['project.long-text', 'project.amounts']);
    await reopenAsBefore();

    const state = await app.call('assistantSettings.dataClasses', undefined);
    expect(state.classes.filter((c) => c.allowed).map((c) => c.key)).toEqual(['project.long-text', 'project.amounts']);
    expect(state.accords).toMatchObject([{ configId: id, covered: ['project.long-text'], missing: ['project.amounts'] }]);

    const before = server.requests.length;
    const refused = await app.call('providers.askPreview', input(id, ['action', 'ligne_budgetaire'])).then(() => null, (e: { code: string; message: string; details?: unknown }) => e);
    expect(refused?.code).toBe('VALIDATION');
    expect(refused?.details).toMatchObject({ reason: 'consent', missing: ['project.amounts'] });
    expect(refused?.message).toContain('Données non couvertes : montants.');
    expect(refused?.message).toContain('rien n’a été envoyé');
    expect(refused?.message).toContain('Services d’IA');
    expect(server.requests.length).toBe(before);

    // L'accord redonné suffit, et l'ouverture suivante ne le retire plus.
    await app.call('assistantSettings.acceptDataClasses', { configId: id, classes: ['project.long-text', 'project.amounts'], consent: true });
    await app.call('workspace.close', undefined);
    await app.call('workspace.open', { directory });
    const preview = await app.call('providers.askPreview', input(id, ['action', 'ligne_budgetaire']));
    expect(preview.request.body).toContain('918273 €');
    expect(preview.request.body).toContain(LONG);
  });

  it('« Tous les projets » : accord à redonner aussi ; « Projet » et les données déjà accordées restent', async () => {
    const id = await connect(['project.people']);
    const ask = { configId: id, assistant: 'portfolio', task: 'portfolio.question', question: 'Où en est-on ?' } as AskInput;
    const preview = await app.call('providers.askPreview', ask);
    await reopenAsBefore();
    const c = (await app.call('providers.list', {})).find((x) => x.id === id)!;
    expect(c.consent?.assistants).toEqual(['project']);
    expect(c.consent?.kinds?.some((k) => k.startsWith('portfolio.'))).toBe(false);
    expect((await app.call('assistantSettings.dataClasses', undefined)).accords).toMatchObject([{ configId: id, covered: ['project.people'], missing: [] }]);
    const sent = chats().length;
    await expect(app.call('providers.ask', { ...ask, fingerprint: preview.fingerprint } as never)).rejects.toMatchObject({ name: 'PosError' });
    expect(chats()).toHaveLength(sent);
  });

  it('montants seuls accordés avant : plus aucun accord de classe ; sans montants : l’accord reste tel quel', async () => {
    const id = await connect(['project.amounts']);
    await reopenAsBefore();
    expect((await app.call('assistantSettings.dataClasses', undefined)).accords).toMatchObject([{ configId: id, covered: [], missing: ['project.amounts'], by: null }]);

    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: id, classes: ['project.people'], consent: true });
    await reopenAsBefore();
    expect((await app.call('assistantSettings.dataClasses', undefined)).accords).toMatchObject([{ configId: id, covered: ['project.people'], missing: [] }]);
  });

  it('accord enregistré illisible : l’espace s’ouvre, rien n’est couvert', async () => {
    const id = await connect(['project.amounts']);
    app.requireSession().db.run('UPDATE provider_data_consents SET classes = ?', '{illisible');
    await reopenAsBefore();
    expect((await app.call('assistantSettings.dataClasses', undefined)).accords).toMatchObject([{ configId: id, covered: [], missing: ['project.amounts'] }]);
  });
});

describe('demande réelle : chaque nombre joint est nommé par le texte de la classe', () => {
  it('« Projet » : lignes de budget, virement et risque ; quantité, délai et cotation restent sur le poste', async () => {
    const said: Record<string, string> = {
      910001: 'prévu', 910002: 'commandé', 910003: 'payé', 910004: 'devis', 910005: 'coût final estimé', 910006: 'prix unitaire',
      910007: 'virement', 910008: 'coût ou gain s’il arrive', 910009: 'coût ou gain après traitement', 910010: 'coût du traitement',
    };
    const create = (typeKey: string, title: string, fields: Record<string, string | number>) => app.call('items.create', { projectId, typeKey, title, fields });
    const a = await create('ligne_budgetaire', 'Serveurs', { montant_prevu: 910001, montant_engage: 910002, montant_realise: 910003, montant_devis: 910004, cout_final_estime: 910005, prix_unitaire: 910006, quantite: 920001 });
    const b = await create('ligne_budgetaire', 'Licences', {});
    await create('virement', 'Virement', { ligne_origine: a.id, ligne_arrivee: b.id, montant: 910007 });
    await create('risque', 'Retard de livraison', { cout_si_arrive: 910008, cout_apres: 910009, cout_traitement: 910010, delai_si_arrive: 920002 });
    const id = await connect(['project.amounts']);
    const p = input(id, ['ligne_budgetaire', 'virement', 'risque']);
    const preview = await app.call('providers.askPreview', p);
    await app.call('providers.ask', { ...p, fingerprint: preview.fingerprint } as never);
    const body = chats().at(-1)!.body;
    expect([...new Set(body.match(/9[12]00\d\d/g))].sort()).toEqual(Object.keys(said).sort());
    const shown = dataClass('project.amounts').description;
    for (const words of Object.values(said)) expect(shown).toContain(words);
  });

  it('« Tous les projets » : les trois totaux du projet, avec les mots du texte', async () => {
    await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 910001, montant_engage: 810002, montant_realise: 710003, montant_devis: 910004, cout_final_estime: 910005 } });
    const id = await connect(['project.amounts']);
    const preview = await app.call('providers.askPreview', { configId: id, assistant: 'portfolio', task: 'portfolio.question', question: 'Où en sont les serveurs ?' } as AskInput);
    expect(preview.request.body).toContain('prévu 910001 €, commandé 810002 €, payé 710003 €');
    expect([...new Set(preview.request.body.match(/\b(?:[789]100\d\d|810002)\b/g))].sort()).toEqual(['710003', '810002', '910001']);
  });
});
