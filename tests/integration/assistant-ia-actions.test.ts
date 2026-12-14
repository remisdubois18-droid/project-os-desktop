/**
 * D-324 (chantier ASSISTANT-IA-ACTIONS) : dans une conversation, l'assistant IA propose des changements (créer une
 * action ou une décision, changer un état ou une échéance) ; chacun devient une proposition du noyau que la personne
 * accepte ou rejette. Serveur simulé local du protocole Anthropic, clé factice : la compatibilité avec le service réel
 * d'Anthropic n'est PAS vérifiée ici.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CONSENT_ASSISTANTS } from '../../src/core/providers/consent';
import { isAskProposal } from '../../src/core/providers/ask-proposals';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-ant-cle-factice-ACTIONS-0042';
let env: TestEnv | undefined;
let server: SimulatedAssistantServer;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, models: ['claude-opus-simule'], reply: () => JSON.stringify({ answer: 'ok', sources: [] }) });
});
afterAll(async () => {
  await server.close();
});
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer le prestataire' });
  const r = await app.call('providers.connectClaude', { key: KEY, baseUrl: server.base.anthropic });
  const c = await app.call('providers.enable', { id: r.config.id, rev: r.config.rev, consent: true, assistants: [...CONSENT_ASSISTANTS] });
  const ask = async (question: string) => {
    const q = { configId: c.id, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action', 'decision'] }, question };
    const preview = await app.call('providers.askPreview', q);
    return { preview, result: await app.call('providers.ask', { ...q, fingerprint: preview.fingerprint }) };
  };
  return { app, projectId, action, ask };
}

const replyWith = (changements: unknown[]) => server.set({ reply: () => JSON.stringify({ answer: 'Voici mes propositions, voir [A-1].', sources: ['A-1'], changements }) });

describe('changements proposés par l’assistant dans une conversation', () => {
  it('les consignes partent avec la demande ; chaque changement devient une proposition en attente, rien n’est appliqué', async () => {
    const { app, projectId, action, ask } = await workspace();
    replyWith([
      { nature: 'creer', type: 'Action', titre: 'Préparer le comité', echeance: '2027-01-15', pourquoi: 'Comité dans un mois' },
      { nature: 'creer', type: 'Décision', titre: 'Retenir la solution B', pourquoi: 'Moins chère' },
      { nature: 'etat', reference: 'A-1', etat: 'En cours', pourquoi: 'Relance faite' },
      { nature: 'echeance', reference: 'A-1', echeance: '2027-02-01' },
      { nature: 'etat', reference: 'A-404', etat: 'Terminée' },
    ]);
    const { preview, result } = await ask('Que proposes-tu ?');
    const body = (JSON.parse(preview.request.body) as { messages: { content: string }[] }).messages[0]!.content;
    expect(body).toContain('"changements"');
    expect(body).toContain('Types que tu peux créer : Action, Décision, Risque.');

    expect(result.error).toBeNull();
    expect(result.proposals.map((p) => p.kind)).toEqual(['create', 'create', 'transition', 'update']);
    expect(result.proposals.every((p) => p.status === 'pending' && p.sourceKind === 'ai' && isAskProposal(p))).toBe(true);
    expect(result.proposals[0]!.payload).toEqual({ title: 'Préparer le comité', fields: expect.objectContaining({ echeance: '2027-01-15' }) });
    expect(result.proposals[0]!.sourceLabel).toBe('Assistant IA (Anthropic Claude, modèle claude-opus-simule)');
    expect(result.proposals[2]).toMatchObject({ targetItemId: action.id, toState: 'en_cours', baseRev: action.rev });
    expect(result.warnings.some((w) => w.includes('A-404'))).toBe(true);
    expect(result.run.counts.proposals).toBe(4);

    // Rien n'est appliqué : l'action est inchangée, aucune décision n'existe encore.
    const items = await app.call('items.list', { projectId });
    expect(items.map((i) => i.title)).toEqual(['Relancer le prestataire']);
    expect((await app.call('items.get', { id: action.id })).state).toBe(action.state);

    // La trace ne garde ni titre ni référence tirés de la réponse.
    const runs = await app.call('providers.askRuns', { projectId });
    expect(runs[0]!.counts).toMatchObject({ proposals: 4, warnings: 1 });
    expect(JSON.stringify(runs)).not.toContain('A-404');
    expect(JSON.stringify(runs)).not.toContain('Préparer le comité');
  });

  it('accepter crée l’élément et la décision entre au registre ; accepter le changement d’état change l’état ; rejeter ne change rien', async () => {
    const { app, projectId, action, ask } = await workspace();
    replyWith([
      { nature: 'creer', type: 'Décision', titre: 'Retenir la solution B', pourquoi: 'Moins chère' },
      { nature: 'etat', reference: 'A-1', etat: 'En cours' },
      { nature: 'creer', type: 'Action', titre: 'Action superflue' },
    ]);
    const { result } = await ask('Propose');
    const [decision, transition, superflue] = result.proposals;

    const accepted = await app.call('proposals.accept', { id: decision!.id });
    expect(accepted.item).toMatchObject({ typeKey: 'decision', title: 'Retenir la solution B' });
    const register = await app.call('decisions.register', { projectId });
    expect(register.entries.map((e) => e.title)).toContain('Retenir la solution B');

    await app.call('proposals.accept', { id: transition!.id });
    expect((await app.call('items.get', { id: action.id })).state).toBe('en_cours');

    await app.call('proposals.reject', { id: superflue!.id, note: 'Inutile' });
    expect((await app.call('items.list', { projectId })).map((i) => i.title).sort()).toEqual(['Relancer le prestataire', 'Retenir la solution B']);
    const left = await app.call('proposals.list', { projectId, status: ['pending'] });
    expect(left).toEqual([]);
  });

  it('un élément changé depuis la proposition : la proposition est périmée et ne s’accepte pas', async () => {
    const { app, action, ask } = await workspace();
    replyWith([{ nature: 'echeance', reference: 'A-1', echeance: '2027-03-01' }]);
    const { result } = await ask('Repousse');
    await app.call('items.update', { id: action.id, rev: action.rev, title: 'Relancer le prestataire (fait)' });
    const [p] = await app.call('proposals.list', { projectId: action.projectId, status: ['pending'] });
    expect(p!.id).toBe(result.proposals[0]!.id);
    expect(p!.stale).toBe(true);
    await expect(app.call('proposals.accept', { id: p!.id })).rejects.toThrow(/périmée/);
  });

  it('un changement d’état que les statuts ne permettent pas est écarté avec un avertissement, les autres restent', async () => {
    const { ask } = await workspace();
    replyWith([
      { nature: 'etat', reference: 'A-1', etat: 'À faire' },
      { nature: 'creer', type: 'Action', titre: 'Garder celle-ci' },
    ]);
    const { result } = await ask('Propose');
    expect(result.proposals.map((p) => p.payload.title)).toEqual(['Garder celle-ci']);
    expect(result.warnings.some((w) => w.startsWith('[A-1] : changement non proposé'))).toBe(true);
    expect(result.run.counts.warnings).toBe(1);
  });

  it('un projet clos : aucune consigne de changement ne part, aucun changement n’est créé', async () => {
    const { app, projectId, ask } = await workspace();
    const project = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Terminé' });
    replyWith([{ nature: 'creer', type: 'Action', titre: 'Ne doit pas exister' }]);
    const { preview, result } = await ask('Propose');
    expect(preview.request.body).not.toContain('Types que tu peux créer');
    expect(result.answer?.text).toBe('Voici mes propositions, voir [A-1].');
    expect(result.proposals).toEqual([]);
    expect(await app.call('proposals.list', { projectId })).toEqual([]);
  });
});
