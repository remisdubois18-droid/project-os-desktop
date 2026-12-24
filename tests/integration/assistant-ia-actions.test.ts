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
  const r = await app.call('providers.connectKey', { providerId: 'anthropic', key: KEY, baseUrl: server.base.anthropic });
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

  it('réponse gardée : elle rend les identifiants de ses changements proposés, sauf si elle est masquée ou si sa trace manque', async () => {
    const { app, projectId, ask } = await workspace();
    replyWith([
      { nature: 'creer', type: 'Action', titre: 'Première' },
      { nature: 'creer', type: 'Action', titre: 'Seconde' },
    ]);
    const { result } = await ask('Propose');
    const kept = async () => (await app.call('providers.answers', undefined))[0]!;
    expect((await app.call('providers.answers', { projectId }))[0]!.proposalIds).toEqual(result.proposals.map((p) => p.id));
    expect(result.proposals).toHaveLength(2);

    const { db } = app.requireSession();
    db.run('UPDATE provider_runs SET proposal_ids = ? WHERE id = ?', 'illisible', result.run.id);
    expect(await kept()).toMatchObject({ masked: false, proposalIds: [] });
    db.run('DELETE FROM provider_runs WHERE id = ?', result.run.id);
    expect(await kept()).toMatchObject({ masked: false, question: 'Propose', proposalIds: [] });
    db.run(`UPDATE provider_answers SET scope_project_id = 'projet-absent-du-poste'`);
    expect(await kept()).toMatchObject({ masked: true, proposalIds: [] });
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

  it('la valeur proposée a changé depuis : la proposition est périmée et ne s’accepte pas ; un autre changement ne la périme pas (D-584)', async () => {
    const { app, action, ask } = await workspace();
    replyWith([{ nature: 'echeance', reference: 'A-1', echeance: '2027-03-01' }]);
    const { result } = await ask('Repousse');
    const pending = async () => (await app.call('proposals.list', { projectId: action.projectId, status: ['pending'] }))[0];
    const renamed = await app.call('items.update', { id: action.id, rev: action.rev, title: 'Relancer le prestataire (fait)' });
    expect((await pending())!.stale).toBe(false);
    await app.call('items.update', { id: action.id, rev: renamed.rev, fields: { echeance: '2027-02-15' } });
    const p = await pending();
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

/** Noms tels que la consigne des personnes les a envoyés (masqués « Personne N » quand le masquage s'applique), dans l'ordre. */
const sentPeople = (userText: string): string[] => {
  const line = userText.split('\n').find((l) => l.includes('Personnes que tu peux désigner comme responsable'));
  if (!line) return [];
  const list = line.slice(line.indexOf(' : ') + 3).replace(/\.( Liste coupée.*)?$/, '');
  return list.split(', ');
};

describe('responsable proposé par l’assistant, choisi parmi les fiches de personnes (D-332)', () => {
  async function withPeople(classes: boolean) {
    const w = await workspace();
    // Deux personnes déjà nommées dans le projet, une troisième seulement inscrite dans la liste de l'espace.
    await w.app.call('people.add', { name: 'Hors Projet' });
    await w.app.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Suivre la recette', fields: { responsable: 'Dominique Leroy' } });
    await w.app.call('items.create', { projectId: w.projectId, typeKey: 'decision', title: 'Choisir l’hébergeur', fields: { decideur: 'Camille Martin' } });
    if (classes) {
      const configId = (await w.app.call('providers.list')).find((c) => c.enabled)!.id;
      await w.app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
      await w.app.call('assistantSettings.acceptDataClasses', { configId, classes: ['project.people'], consent: true });
    }
    return w;
  }

  it('classe « Personnes » cochée : la liste part, le responsable revient en clair et n’est appliqué qu’à l’acceptation', async () => {
    const { app, projectId, action, ask } = await withPeople(true);
    let sent: string[] = [];
    server.set({
      reply: (text) => {
        sent = sentPeople(text);
        // Camille Martin, Dominique Leroy (ordre alphabétique de la liste) : le modèle ne voit que ce qui est parti.
        return JSON.stringify({
          answer: 'Voir [A-1].',
          sources: ['A-1'],
          changements: [
            { nature: 'creer', type: 'Action', titre: 'Préparer le comité', responsable: sent[1], pourquoi: 'Elle anime le comité' },
            { nature: 'responsable', reference: 'A-1', responsable: sent[0], pourquoi: 'Suit le prestataire' },
            { nature: 'responsable', reference: 'A-1', responsable: 'Inconnu Total' },
          ],
        });
      },
    });
    const { preview, result } = await ask('Qui devrait s’en occuper ?');
    const body = (JSON.parse(preview.request.body) as { messages: { content: string }[] }).messages[0]!.content;
    expect(body).toContain('Types qui ont un responsable : Action, Décision, Risque.');
    expect(body).toContain('Personnes que tu peux désigner comme responsable (écris le nom exactement ainsi) : ');
    expect(sent).toEqual(['Camille Martin', 'Dominique Leroy']);
    // Seules les personnes déjà nommées dans les éléments envoyés partent : jamais toute la liste de l'espace.
    expect(body).not.toContain('Hors Projet');

    expect(result.error).toBeNull();
    expect(result.proposals.map((p) => p.kind)).toEqual(['create', 'update']);
    expect(result.proposals[0]!.payload.fields).toMatchObject({ responsable: 'Dominique Leroy' });
    expect(result.proposals[1]).toMatchObject({ targetItemId: action.id, payload: { fields: { responsable: 'Camille Martin' } } });
    expect(result.warnings.some((w) => w.includes('Inconnu Total') && w.includes('absent de la liste des personnes'))).toBe(true);

    // Rien n'est appliqué avant l'acceptation ; accepter pose le nom exact de la fiche.
    expect((await app.call('items.get', { id: action.id })).fields.responsable ?? null).toBeNull();
    await app.call('proposals.accept', { id: result.proposals[1]!.id });
    expect((await app.call('items.get', { id: action.id })).fields.responsable).toBe('Camille Martin');
    const created = await app.call('proposals.accept', { id: result.proposals[0]!.id });
    expect(created.item!.fields.responsable).toBe('Dominique Leroy');
    // Aucune fiche n'a été inventée.
    expect((await app.call('people.list')).people.map((p) => p.name).sort()).toEqual(['Camille Martin', 'Dominique Leroy', 'Hors Projet']);
    expect((await app.call('items.list', { projectId })).length).toBe(4);
  });

  it('classe « Personnes » non cochée : aucune liste ne part, un responsable proposé n’est pas repris', async () => {
    const { ask } = await withPeople(false);
    replyWith([
      { nature: 'creer', type: 'Action', titre: 'Sans responsable', responsable: 'Camille Martin' },
      { nature: 'responsable', reference: 'A-1', responsable: 'Camille Martin' },
    ]);
    const { preview, result } = await ask('Qui ?');
    expect(preview.request.body).not.toContain('Personnes que tu peux désigner');
    expect(preview.request.body).not.toContain('Types qui ont un responsable');
    for (const name of ['Camille Martin', 'Dominique Leroy', 'Hors Projet']) expect(preview.request.body, name).not.toContain(name);
    expect(result.proposals.map((p) => p.kind)).toEqual(['create']);
    expect(result.proposals[0]!.payload.fields).not.toHaveProperty('responsable');
    expect(result.warnings.some((w) => w.includes('responsable « Camille Martin » non repris'))).toBe(true);
    expect(result.warnings.some((w) => w.includes('aucun responsable ne peut être proposé'))).toBe(true);
  });
});
