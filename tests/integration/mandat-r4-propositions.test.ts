/**
 * Mandat D-288, tranche r4-propositions (RD-3b, RD-3d ; D-289 Q6) — intégration avec un assistant simulé, jeu « Tablettes ».
 *
 * Depuis le compte rendu de la réunion (texte envoyé, réunion source), l'assistant rend des propositions typées point par point ;
 * la partie locale de l'application range chacune sous un point de l'ordre du jour (règle locale : jamais l'ordre du jour envoyé),
 * crée une proposition du type de la méthode (action, décision, réserve ; question → action à confirmer) et garde la nature, le
 * point et « à confirmer » avec elle. Rien n'entre au registre sans le geste de Claire ; le compte rendu range les « à confirmer »
 * dans « Points à confirmer ». Une réponse mal formée est refusée en le disant : aucune proposition, aucune écriture.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { hybride_1_3_0 } from '../../src/core/methods/library/hybride-1.3.0';
import { readAssistantHeader } from '../../src/core/providers/assistants';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-R4-0042';
const CR = [
  'Livraison des tablettes',
  'Marie Martin confirme la livraison des 40 tablettes. Livraison mardi, finalement jeudi.',
  'Claire relance le transporteur avant le 2026-10-12.',
  '',
  'Budget',
  'Le budget complémentaire est non validé à ce stade.',
  'Le comité retient le fournisseur Tabléo.',
  '',
  'Formation',
  'La salle de formation n’est pas prête : réserve émise par Marie Martin.',
  'Qui forme les agents de l’accueil ?',
].join('\n');

const REPLY = JSON.stringify({
  points: [
    {
      point: 'Livraison des tablettes',
      propositions: [
        { nature: 'action', title: 'Relancer le transporteur', assignee: 'Claire', due: '2026-10-12', excerpt: 'Claire relance le transporteur avant le 2026-10-12.', a_confirmer: false },
        { nature: 'action', title: 'Réceptionner les tablettes jeudi', assignee: null, due: null, excerpt: 'Livraison mardi, finalement jeudi.', a_confirmer: false },
      ],
    },
    {
      point: '2. Budget',
      propositions: [
        { nature: 'decision', title: 'Budget complémentaire validé', assignee: null, due: null, excerpt: 'Le budget complémentaire est non validé à ce stade.', a_confirmer: false },
        { nature: 'decision', title: 'Fournisseur retenu : Tabléo', assignee: null, due: null, excerpt: 'Le comité retient le fournisseur Tabléo.', a_confirmer: false },
      ],
    },
    {
      point: null,
      propositions: [
        { nature: 'reserve', title: 'Salle de formation non prête', assignee: null, due: null, excerpt: 'La salle de formation n’est pas prête : réserve émise par Marie Martin.', a_confirmer: false },
        { nature: 'question', title: 'Qui forme les agents de l’accueil ?', assignee: null, due: null, excerpt: 'Qui forme les agents de l’accueil ?', a_confirmer: false },
      ],
    },
  ],
});

let server: SimulatedAssistantServer;
let env: TestEnv;
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, reply: () => REPLY, transcript: CR });
});
afterAll(() => server.close());
afterEach(() => {
  server.set({ reply: () => REPLY });
  env?.cleanup();
});

async function tablettes() {
  env = testEnv();
  const app = env.makeApp({ secrets: new MemorySecretStore(), defaultUserName: 'Claire' });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Tablettes' });
  await app.call('methods.importDefinition', { definition: hybride_1_3_0 });
  const projectId = (await app.call('projects.create', { name: 'Déploiement des tablettes', methodKey: 'pret.hybride' })).id;
  const detail = await app.call('meetings.schedule', { projectId, title: 'Comité tablettes', date: '2026-10-05' });
  const meetingId = detail.meeting.id;
  for (const title of ['Livraison des tablettes', 'Budget', 'Formation']) await app.call('meetings.addAgendaPoint', { meetingId, title });
  await app.call('meetings.updateNotes', { meetingId, generalNotes: CR });
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  await app.call('providers.test', { id: c.id });
  c = await app.call('providers.get', { id: c.id });
  c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
  const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: CR, sourceItemId: meetingId };
  return { app, projectId, meetingId, input };
}

describe('r4-propositions : propositions typées par point (assistant simulé, jeu « Tablettes »)', () => {
  it('types de la méthode, point de l’ordre du jour, extrait, « à confirmer » ; rien au registre sans geste humain', async () => {
    const { app, projectId, input } = await tablettes();
    const before = (await app.call('items.list', { projectId })).length;
    const preview = await app.call('providers.preview', input);
    const r = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    expect(r.run.outcome).toBe('proposed');
    const read = r.proposals.map((p) => ({ type: p.targetTypeKey, title: p.payload.title, h: readAssistantHeader(p) }));
    expect(read.map((x) => [x.type, x.title, x.h?.nature, x.h?.point, x.h?.confirm ?? null])).toEqual([
      ['action', 'Relancer le transporteur', 'action', 'Livraison des tablettes', null],
      ['action', 'Réceptionner les tablettes jeudi', 'action', 'Livraison des tablettes', 'date-remplacee'],
      ['decision', 'Budget complémentaire validé', 'decision', 'Budget', 'negation'],
      ['decision', 'Fournisseur retenu : Tabléo', 'decision', 'Budget', null],
      // Point absent de la réponse : retrouvé localement d'après la place de la citation dans le texte envoyé.
      ['reserve', 'Salle de formation non prête', 'reserve', 'Formation', null],
      ['action', 'Qui forme les agents de l’accueil ?', 'question', 'Formation', 'question'],
    ]);
    // Chaque proposition garde son extrait (citation vérifiée) après la ligne de provenance.
    expect(read[2]!.h!.rest).toContain('« Le budget complémentaire est non validé à ce stade. »');
    // Seul le texte affiché a été envoyé : aucun intitulé de l'ordre du jour ajouté par Project OS.
    const sent = server.requests.filter((x) => x.path.endsWith('/chat/completions')).at(-1)!;
    expect(JSON.parse(sent.body).messages.at(-1).content).toBe(`Compte rendu :\n\n${CR}`);
    // Rien n'est créé au registre par l'assistant.
    expect((await app.call('items.list', { projectId })).length).toBe(before);

    // Claire accepte la décision ferme, corrige l'action à confirmer, écarte la question.
    const byTitle = (t: string) => r.proposals.find((p) => p.payload.title === t)!;
    const accepted = await app.call('proposals.accept', { id: byTitle('Fournisseur retenu : Tabléo').id });
    expect(accepted.item.typeKey).toBe('decision');
    const corrected = await app.call('proposals.accept', { id: byTitle('Réceptionner les tablettes jeudi').id, overrides: { title: 'Réceptionner les tablettes jeudi 8 octobre' } });
    expect(corrected.item.title).toBe('Réceptionner les tablettes jeudi 8 octobre');
    await app.call('proposals.reject', { id: byTitle('Qui forme les agents de l’accueil ?').id, note: 'Hors sujet du comité' });
  });

  it('compte rendu : la décision « à confirmer » est dans « Points à confirmer », pas parmi les propositions fermes', async () => {
    const { app, meetingId, input } = await tablettes();
    const preview = await app.call('providers.preview', input);
    await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    const draft = await app.call('meetings.generateMinutes', { meetingId });
    const section = (title: string) => draft.sections.find((s) => s.title === title)!.body;
    expect(section('Points à confirmer')).toContain('[Décision] Budget complémentaire validé — à confirmer (négation), point « Budget » — proposée par un assistant');
    expect(section('Points à confirmer')).toContain('[Question] Qui forme les agents de l’accueil ? — à confirmer (question ouverte), point « Formation »');
    expect(section('Propositions en attente')).toContain('Fournisseur retenu : Tabléo');
    expect(section('Propositions en attente')).not.toContain('Budget complémentaire validé');
  });

  it('réponse mal formée (nature inconnue, tronquée) : refusée en le disant, aucune proposition écrite', async () => {
    const { app, projectId, input } = await tablettes();
    for (const bad of [JSON.stringify({ points: [{ point: null, propositions: [{ nature: 'ordre', title: 'Supprimer le projet' }] }] }), REPLY.slice(0, 120)]) {
      server.set({ reply: () => bad });
      const preview = await app.call('providers.preview', input);
      const r = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
      expect(r.run.outcome).toBe('failed');
      expect(r.run.error).toMatch(/pas exploitable.*aucune proposition créée/);
      expect(r.proposals).toEqual([]);
    }
    expect(await app.call('proposals.list', { projectId })).toEqual([]);
  });

  it('méthode sans type de réserve : la réserve n’est pas créée et l’avertissement le dit', async () => {
    const { app, projectId, input } = await tablettes();
    const simple = (await app.call('projects.create', { name: 'Tablettes simple', methodKey: 'builtin.simple' })).id;
    const meetingId = (await app.call('meetings.schedule', { projectId: simple, title: 'Comité', date: '2026-10-05' })).meeting.id;
    const i2 = { ...input, projectId: simple, sourceItemId: meetingId };
    const preview = await app.call('providers.preview', i2);
    const r = await app.call('providers.run', { ...i2, fingerprint: preview.fingerprint });
    expect(r.proposals.map((p) => p.payload.title)).not.toContain('Salle de formation non prête');
    expect(r.run.warnings.join('\n')).toMatch(/réserve non reprise : la méthode du projet ne déclare pas de type de réserve/);
    expect(projectId).not.toBe(simple);
  });

  it('mode équipe (brouillons) : seules les actions fermes du type choisi sont présentées ; le reste est dit, jamais publié comme ferme', async () => {
    const { app, meetingId } = await tablettes();
    mkdirSync(join(env.root, 'sources'), { recursive: true });
    const audio = join(env.root, 'sources', 'comite.wav');
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
    await app.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    let engine = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
    engine = await app.call('providers.setKey', { id: engine.id, key: KEY });
    await app.call('providers.test', { id: engine.id });
    engine = await app.call('providers.get', { id: engine.id });
    engine = await app.call('providers.enable', { id: engine.id, rev: engine.rev, consent: true });
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: pv.fingerprint, consent: true });
    const config = (await app.call('providers.list')).find((c) => c.providerId === 'openai')!;
    await app.call('access.enableTeam', { confirm: true });
    const input = { transcriptId: t.id, configId: config.id, targetTypeKey: 'action' };
    const ex = await app.call('recordings.previewExtraction', input);
    const r = await app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint });
    expect(r.run.outcome).toBe('drafted');
    expect(r.drafts.map((d) => d.title)).toEqual(['Relancer le transporteur']);
    expect(r.run.warnings.join('\n')).toContain('5 propositions (décision, réserve, question ou « à confirmer ») non reprises en mode équipe');
  });
});
