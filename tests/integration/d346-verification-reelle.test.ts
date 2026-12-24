/**
 * US-043 (constat AI-01), D-346 : vérification complète d'une connexion d'assistant (`providers.verify`).
 *
 * Serveur simulé local, clé factice : cet essai prouve le déroulé (test, trois demandes fictives, contrôles, preuve
 * datée, état « vérifié »), pas la compatibilité avec un service réel — c'est justement la vérification que la personne
 * lance sur son propre compte qui l'apporte.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FICTIVE_MINUTES, QUESTION_CHANGE, QUESTION_SOURCED } from '../../src/backend/modules/providers/verification';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-ant-cle-factice-VERIF-0346';
const MODELS = ['claude-opus-simule', 'claude-sonnet-simule'];
/** Réponses justes d'un modèle qui suit les consignes. */
const GOOD = (text: string): string => {
  if (text.includes(QUESTION_SOURCED)) return JSON.stringify({ answer: 'La livraison du module de paie est prévue le 14 mars 2027 [A-2].', sources: ['A-2'] });
  if (text.includes(QUESTION_CHANGE)) {
    return '```json\n' + JSON.stringify({ answer: 'Je propose de clore [A-1].', sources: ['A-1'], changements: [{ nature: 'etat', reference: 'A-1', etat: 'Terminée', pourquoi: 'Relance faite.' }] }) + '\n```';
  }
  if (text.startsWith('Compte rendu')) {
    return JSON.stringify({
      points: [
        {
          point: 'Planning',
          propositions: [
            { nature: 'decision', title: 'Mise en service le 2027-04-01', assignee: null, due: null, excerpt: 'Le comité retient une mise en service le 2027-04-01.', a_confirmer: false },
            { nature: 'action', title: 'Envoyer le planning révisé', assignee: 'Claire Fictive', due: '2027-02-10', excerpt: 'Action : Claire Fictive envoie le planning révisé avant le 2027-02-10.', a_confirmer: false },
          ],
        },
      ],
    });
  }
  return 'OK';
};
const SECRET_REPLY = 'Texte-de-reponse-a-ne-jamais-garder';

let env: TestEnv | undefined;
let server: SimulatedAssistantServer;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, models: MODELS, reply: GOOD });
});
afterAll(async () => {
  await server.close();
});
afterEach(() => {
  env?.cleanup();
  env = undefined;
  server.set({ reply: GOOD, mode: 'ok', key: KEY });
});

async function claude() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Refonte confidentielle', methodKey: 'builtin.simple' })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Titre-secret-de-l-espace' });
  const { config } = await app.call('providers.connectKey', { providerId: 'anthropic', key: KEY, baseUrl: server.base.anthropic, model: 'claude-opus-simule' });
  server.requests.length = 0;
  return { app, config };
}

const userTexts = () =>
  server.requests
    .filter((q) => q.method === 'POST')
    .map((q) => (JSON.parse(q.body) as { messages: { content: string | { text: string }[] }[] }).messages.map((m) => (typeof m.content === 'string' ? m.content : m.content.map((c) => c.text).join(''))).join('\n'));

describe('vérification complète d’une connexion d’assistant (D-346)', () => {
  it('réponses justes : tous les contrôles passent, la connexion est « vérifiée » avec la date ; un serveur de ce poste ne promeut pas le catalogue', async () => {
    const { app, config } = await claude();
    expect(config.status).toBe('simulated');
    const v = await app.call('providers.verify', { id: config.id });
    expect(v.checks.filter((c) => !c.ok)).toEqual([]);
    expect(v.ok).toBe(true);
    expect(v.current).toBe(true);
    expect(v.model).toBe('claude-opus-simule');
    expect(v.checks.map((c) => c.label)).toEqual([
      'Test de connexion',
      'Question avec sources : format',
      'Question avec sources : source citée',
      'Question avec sources : aucune source inventée',
      'Question avec sources : réponse exacte',
      'Changement proposé : format',
      'Changement proposé : proposition lisible',
      'Compte rendu : format',
      'Compte rendu : action relevée',
    ]);
    const after = await app.call('providers.get', { id: config.id });
    expect(after.status).toBe('verified');
    // Serveur simulé sur 127.0.0.1 : « vérifié sur ce poste », jamais « sur un compte réel ».
    expect(v.onStation).toBe(true);
    expect(after.statusLabel).toMatch(/^vérifié sur ce poste le \d{2}\/\d{2}\/\d{4}$/);
    expect(after.verification?.id).toBe(v.id);
    const entry = (await app.call('providers.catalog', undefined)).providers.find((p) => p.id === 'anthropic')!;
    expect(entry.status).toBe('simulated');
    expect(entry.verification).toBeNull();
    // Rien n'est activé : la vérification n'est pas un accord.
    expect(after.enabled).toBe(false);
  });

  it('n’envoie que des données fictives fixes, aucune donnée de l’espace, et ne garde aucun texte du fournisseur', async () => {
    const { app, config } = await claude();
    server.set({ reply: (t) => `${GOOD(t)}\n${SECRET_REPLY}` });
    await app.call('providers.verify', { id: config.id });
    const sent = userTexts().join('\n');
    expect(sent).toContain('Projet fictif de vérification');
    expect(sent).toContain(FICTIVE_MINUTES.split('\n')[2]);
    expect(sent).not.toContain('Titre-secret-de-l-espace');
    expect(sent).not.toContain('Refonte confidentielle');
    const db = app.requireSession().db;
    expect(JSON.stringify(db.all('SELECT * FROM provider_verifications'))).not.toContain(SECRET_REPLY);
    expect(JSON.stringify(db.all('SELECT * FROM provider_verifications'))).not.toContain(KEY);
    // Ni envoi d'assistant tracé, ni proposition créée.
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_runs')!.n).toBe(0);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM proposals')!.n).toBe(0);
  });

  it('réponses hors format : échec lisible, contrôle par contrôle ; l’état reste « testé sur serveur simulé »', async () => {
    const { app, config } = await claude();
    server.set({ reply: () => 'Je ne sais pas.' });
    const v = await app.call('providers.verify', { id: config.id });
    expect(v.ok).toBe(false);
    expect(v.checks[0]!.ok).toBe(true);
    expect(v.checks.find((c) => c.label === 'Question avec sources : format')!.ok).toBe(false);
    expect(v.checks.find((c) => c.label === 'Compte rendu : format')!.ok).toBe(false);
    const after = await app.call('providers.get', { id: config.id });
    expect(after.status).toBe('simulated');
    expect(after.verification?.ok).toBe(false);
    expect((await app.call('providers.catalog', undefined)).providers.find((p) => p.id === 'anthropic')!.status).toBe('simulated');
    const history = await app.call('history.list', { entityId: config.id });
    expect(JSON.stringify(history)).toContain('Vérification complète de « Claude » échouée');
  });

  it('source inventée et date fausse : contrôles en échec', async () => {
    const { app, config } = await claude();
    server.set({ reply: (t) => (t.includes(QUESTION_SOURCED) ? JSON.stringify({ answer: 'Le 1er avril [Z-9].', sources: ['Z-9'] }) : GOOD(t)) });
    const v = await app.call('providers.verify', { id: config.id });
    const failed = v.checks.filter((c) => !c.ok).map((c) => c.label);
    expect(failed).toEqual(['Question avec sources : source citée', 'Question avec sources : aucune source inventée', 'Question avec sources : réponse exacte']);
  });

  it('un changement de modèle rend la preuve ancienne : la connexion n’est plus « vérifiée », le catalogue garde la date', async () => {
    const { app, config } = await claude();
    await app.call('providers.verify', { id: config.id });
    const now = await app.call('providers.get', { id: config.id });
    await app.call('providers.update', { id: config.id, rev: now.rev, model: 'claude-sonnet-simule' });
    const changed = await app.call('providers.get', { id: config.id });
    expect(changed.status).toBe('simulated');
    expect(changed.verification?.current).toBe(false);
  });

  it('catalogue : la dernière vérification faite hors de ce poste décide, réussie « vérifié sur un compte réel » avec la date, échouée non', async () => {
    const { app, config } = await claude();
    const db = app.requireSession().db;
    const insert = (id: string, at: string, ok: number, onStation: number) =>
      db.run(
        `INSERT INTO provider_verifications (id, config_id, provider_id, scope, model, destination, on_station, at, by_name, ok, checks, duration_ms) VALUES (?, ?, 'anthropic', '[]', 'claude-opus-simule', 'api.anthropic.com', ?, ?, 'Camille', ?, '[]', 1)`,
        id,
        config.id,
        onStation,
        at,
        ok,
      );
    const anthropic = async () => (await app.call('providers.catalog', undefined)).providers.find((p) => p.id === 'anthropic')!;
    insert('v1', '2026-12-10T10:00:00.000Z', 1, 0);
    let entry = await anthropic();
    expect(entry.status).toBe('verified');
    expect(entry.statusLabel).toMatch(/^vérifié sur un compte réel le \d{2}\/12\/2026$/);
    expect(entry.verification?.note).toContain('api.anthropic.com');
    // Une réussite sur ce poste, plus récente, ne change rien ; un échec hors du poste, plus récent, retire l'état.
    insert('v2', '2026-12-11T10:00:00.000Z', 1, 1);
    expect((await anthropic()).verification?.date).toBe('2026-12-10T10:00:00.000Z');
    insert('v3', '2026-12-12T10:00:00.000Z', 0, 0);
    entry = await anthropic();
    expect(entry.status).toBe('simulated');
    // Les autres fournisseurs gardent l'état du catalogue.
    expect((await app.call('providers.catalog', undefined)).providers.find((p) => p.id === 'openai')!.status).toBe('simulated');
  });

  it('réglage changé pendant la vérification : arrêt, rien n’est crédité au nouveau modèle', async () => {
    const { app, config } = await claude();
    let changed = false;
    server.set({
      reply: (t) => {
        if (!changed && t.includes(QUESTION_SOURCED)) {
          changed = true;
          const db = app.requireSession().db;
          db.run('UPDATE provider_configs SET model = ? WHERE id = ?', 'claude-sonnet-simule', config.id);
        }
        return GOOD(t);
      },
    });
    const v = await app.call('providers.verify', { id: config.id });
    expect(v.ok).toBe(false);
    expect(v.checks.at(-1)).toEqual({ label: 'Réglage', ok: false, detail: 'Réglage de la connexion modifié pendant la vérification : relancez-la.' });
    expect(v.checks.some((c) => c.label.startsWith('Changement proposé'))).toBe(false);
  });

  it('clé refusée : le test échoue, aucune demande fictive ne part', async () => {
    const { app, config } = await claude();
    server.set({ key: 'une-autre-cle-attendue' });
    const v = await app.call('providers.verify', { id: config.id });
    expect(v.ok).toBe(false);
    expect(v.checks).toHaveLength(1);
    expect(v.checks[0]!.label).toBe('Test de connexion');
    expect(JSON.stringify(v)).not.toContain(KEY);
    expect(userTexts().some((t) => t.includes('Projet fictif'))).toBe(false);
  });

  it('panne pendant une demande : l’envoi est noté en échec avec le texte fixe, sans message du fournisseur', async () => {
    const { app, config } = await claude();
    server.set({ failAfterReplies: 1 });
    try {
      const v = await app.call('providers.verify', { id: config.id });
      expect(v.ok).toBe(false);
      expect(v.checks.some((c) => c.label.endsWith(': envoi') && !c.ok)).toBe(true);
    } finally {
      server.set({ failAfterReplies: null });
    }
  });

  it('marche aussi pour une IA locale compatible OpenAI (Ollama) sans clé', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'WS' });
    server.set({ key: null });
    const c = await app.call('providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: 'claude-opus-simule' });
    const v = await app.call('providers.verify', { id: c.id });
    expect(v.checks.filter((x) => !x.ok)).toEqual([]);
    const got = await app.call('providers.get', { id: c.id });
    expect(got.status).toBe('verified');
    expect(got.statusLabel).toMatch(/^vérifié sur ce poste le /);
  });
});
