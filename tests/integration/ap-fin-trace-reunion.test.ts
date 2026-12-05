/**
 * AP-FIN-C (UC-41, UC-31 ; D-255, décision Q1 (a) de la coordination, D-267) — trace d'une extraction « Réunion — actions »
 * sans texte écrit par le modèle.
 *
 * La trace d'un envoi (`provider_runs.warnings`, rendue par `providers.runs` à d'autres comptes) ne garde que des
 * **formes codées** (rang, code, nombres) : ni titre, ni échéance, ni responsable, ni citation, ni étiquette tirés de la
 * réponse de l'assistant. Le texte complet reste dans la réponse de l'appel, au seul appelant. Branche « mode équipe »
 * (`recordingGuard.defer`, brouillons) comprise (C1) ; tout avertissement sans forme codée devient un code générique (C2).
 * Seules les nouvelles traces changent (M1) : aucune ligne déjà écrite n'est touchée par cette tranche.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { withoutUnknownLabels } from '../../src/backend/modules/providers/anonymize';
import { codedWarningText, keptWarningTexts, padWarningCodes, parseMeetingActions, type ParsedActions } from '../../src/core/providers/assistants';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-APFINC-0077';
/** Titre et nom témoins (fiche AP-FINALISATION, AP-FIN-C, point 2). */
const TITLE = 'Relancer Sophie avant le 12';
const PERSON = 'Sophie';
/** Échéance invalide (avertissement qui la cite), citation introuvable, responsable : tous écrits par le modèle. */
const DUE = 'le 12 mars';
const ASSIGNEE = 'Sophie Marchal';
const FAKE_EXCERPT = 'Sophie a promis le devis du traiteur';
const WITNESSES = [TITLE, PERSON, DUE, 'Marchal', 'traiteur', 'Second titre témoin'];
const TEXT = 'Compte rendu du comité : il faut relancer la personne chargée du devis avant le 12.';
const REPLY = JSON.stringify({
  actions: [
    { title: TITLE, assignee: ASSIGNEE, due: DUE, excerpt: FAKE_EXCERPT },
    { title: 'Second titre témoin', assignee: null, due: null, excerpt: null },
    { title: '', assignee: 'Sophie Marchal', due: null, excerpt: null },
  ],
});
/** Formes codées attendues (littérales : une mutation du formateur fait échouer l'essai). */
const CODED = [
  'Élément 1 : échéance non reprise (date AAAA-MM-JJ attendue) ; titre et valeur montrés à l’envoi seulement, non conservés.',
  'Élément 1 : citation non retrouvée mot pour mot dans la partie envoyée, retirée ; vérifiez la justification avant de valider ; titre et citation montrés à l’envoi seulement, non conservés.',
  'Élément 2 : citation absente ; vérifiez la justification avant de valider ; titre montré à l’envoi seulement, non conservé.',
  'Élément 3 ignoré : aucun titre.',
];

let server: SimulatedAssistantServer;
let env: TestEnv;
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, transcript: TEXT, reply: () => REPLY });
});
afterAll(() => server.close());
afterEach(() => {
  server.set({ reply: () => REPLY, transcript: TEXT });
  env?.cleanup();
});

/** Recherche brute : lignes de `provider_runs` (toutes colonnes) qui contiennent un témoin. */
function runsWith(app: BackendApp, needles: readonly string[]): string[] {
  const flat = JSON.stringify(app.requireSession().db.all('SELECT * FROM provider_runs'));
  return needles.filter((n) => flat.includes(n));
}
/** Événements de l'historique des exécutions d'assistant (`provider_run`) qui contiennent un témoin. */
function runEventsWith(app: BackendApp, needles: readonly string[]): string[] {
  const flat = JSON.stringify(app.requireSession().db.all("SELECT * FROM events WHERE entity_kind = 'provider_run'"));
  return needles.filter((n) => flat.includes(n));
}

async function workspace(name = 'Camille') {
  env = testEnv();
  const app = env.makeApp({ secrets: new MemorySecretStore(), defaultUserName: name });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
  const projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  return { app, projectId };
}
async function provider(app: BackendApp, providerId: string) {
  let c = await app.call('providers.create', { providerId, baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

describe('AP-FIN-C : trace de « Réunion — actions » sans texte du modèle', () => {
  it('mode individuel : titre et nom témoins absents de provider_runs (recherche brute), présents dans la réponse de l’appel', async () => {
    const { app, projectId } = await workspace();
    const c = await provider(app, 'openai');
    const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: TEXT };
    const preview = await app.call('providers.preview', input);
    const r = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    expect(r.run.outcome).toBe('proposed');
    expect(r.proposals.map((p) => p.payload.title)).toEqual([TITLE, 'Second titre témoin']);
    // Réponse de l'appel (au seul appelant) : inchangée, titres et valeurs cités.
    expect(r.run.warnings).toEqual([
      `« ${TITLE} » : échéance « ${DUE} » non reprise (date AAAA-MM-JJ attendue).`,
      `« ${TITLE} » : citation non retrouvée mot pour mot dans la partie envoyée, retirée ; vérifiez la justification avant de valider.`,
      '« Second titre témoin » : citation absente ; vérifiez la justification avant de valider.',
      'Élément 3 ignoré : aucun titre.',
    ]);
    // Trace : formes codées seulement, une par avertissement, dans le même ordre.
    expect(runsWith(app, WITNESSES)).toEqual([]);
    expect(runEventsWith(app, WITNESSES)).toEqual([]);
    const kept = (await app.call('providers.runs', { projectId })).find((x) => x.id === r.run.id)!;
    expect(kept.warnings).toEqual(CODED);
    // Persistance : relue après réouverture, identique.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect((await app.call('providers.runs', { projectId })).find((x) => x.id === r.run.id)!.warnings).toEqual(CODED);
    expect(runsWith(app, WITNESSES)).toEqual([]);
  });

  it('mode équipe (brouillons, `recordingGuard.defer`) : témoins absents de provider_runs, présents dans la réponse de l’appel (C1)', async () => {
    const { app, projectId } = await workspace();
    // Réunion, information, accord d'enregistrement, audio importé, transcription, assistant activé.
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
    mkdirSync(join(env.root, 'sources'), { recursive: true });
    const audio = join(env.root, 'sources', 'comite.wav');
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
    await app.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const engine = await provider(app, 'transcription-external');
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: pv.fingerprint, consent: true });
    const config = await provider(app, 'openai');
    await app.call('access.enableTeam', { confirm: true });
    const input = { transcriptId: t.id, configId: config.id, targetTypeKey: 'action' };
    const ex = await app.call('recordings.previewExtraction', input);
    const r = await app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint });
    expect(r.run.outcome).toBe('drafted');
    expect(r.drafts.map((d) => d.title)).toEqual([TITLE, 'Second titre témoin']);
    const TEAM = 'Mode équipe : les propositions ne sont pas créées ici — à publier dans l’équipe depuis la transcription.';
    // Réponse de l'appel : texte complet (inchangé), puis la mention fixe du mode équipe.
    expect(r.run.warnings).toEqual([
      `« ${TITLE} » : échéance « ${DUE} » non reprise (date AAAA-MM-JJ attendue).`,
      `« ${TITLE} » : citation non retrouvée mot pour mot dans la partie envoyée, retirée ; vérifiez la justification avant de valider.`,
      '« Second titre témoin » : citation absente ; vérifiez la justification avant de valider.',
      'Élément 3 ignoré : aucun titre.',
      TEAM,
    ]);
    expect(runsWith(app, WITNESSES)).toEqual([]);
    expect(runEventsWith(app, WITNESSES)).toEqual([]);
    const kept = (await app.call('providers.runs', { projectId })).find((x) => x.id === r.run.id)!;
    expect(kept.warnings).toEqual([...CODED, TEAM]);
  });

  it('texte en plusieurs parties : nombre de parties et doublons gardés en nombres, partie citée, aucun titre (C2, C4)', async () => {
    const { app, projectId } = await workspace();
    const c = await provider(app, 'openai');
    // Chaque partie renvoie la même action (doublon entre parties) ; la seconde partie a aussi une action sans citation.
    server.set({
      reply: (text: string) =>
        JSON.stringify({
          actions: text.includes('Fin du comité')
            ? [{ title: TITLE, assignee: null, due: null, excerpt: null }, { title: 'Second titre témoin', assignee: null, due: null, excerpt: 'Fin du comité' }]
            : [{ title: TITLE, assignee: null, due: null, excerpt: null }],
        }),
    });
    const long = `${'Phrase du comité sans action particulière. '.repeat(500)}\n\nFin du comité : relancer avant le 12.`;
    const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: long };
    const preview = await app.call('providers.preview', input);
    expect(preview.requests).toHaveLength(2);
    const r = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    expect(r.run.outcome).toBe('proposed');
    expect(r.proposals.map((p) => p.payload.title)).toEqual([TITLE, 'Second titre témoin']);
    expect(r.run.warnings).toEqual([
      'Texte envoyé en 2 parties (20 000 caractères au plus chacune).',
      `« ${TITLE} » : citation absente ; vérifiez la justification avant de valider.`,
      `« ${TITLE} » : citation absente ; vérifiez la justification avant de valider.`,
      '1 action en double entre les parties du texte : non reprise.',
    ]);
    expect(runsWith(app, WITNESSES)).toEqual([]);
    expect((await app.call('providers.runs', { projectId })).find((x) => x.id === r.run.id)!.warnings).toEqual([
      'Texte envoyé en 2 parties (20 000 caractères au plus chacune).',
      'Élément 1 de la partie 1 : citation absente ; vérifiez la justification avant de valider ; titre montré à l’envoi seulement, non conservé.',
      'Élément 1 de la partie 2 : citation absente ; vérifiez la justification avant de valider ; titre montré à l’envoi seulement, non conservé.',
      '1 action en double entre les parties du texte : non reprise.',
    ]);
  });

  it('étiquette que ce poste n’a pas posée (IA-ANON, `withoutUnknownLabels`) : code dans la trace, jamais l’étiquette ni le titre (C2)', async () => {
    const ONLINE_HOST = 'ia-en-ligne.localhost';
    const realFetch = globalThis.fetch;
    vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => realFetch(typeof input === 'string' ? input.replace(`//${ONLINE_HOST}:`, '//127.0.0.1:') : input, init));
    try {
      env = testEnv();
      const app = env.makeApp({ secrets: new MemorySecretStore() });
      await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
      await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
      const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
      await app.call('people.add', { name: 'Mia Durand-Vasseur' });
      let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`), model: 'modele-simule-a', options: { allowInsecure: true } } as never);
      c = await app.call('providers.setKey', { id: c.id, key: KEY });
      expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
      c = await app.call('providers.get', { id: c.id });
      c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['meeting-actions'] } as never);
      server.set({ reply: () => JSON.stringify({ actions: [{ title: 'Relancer Personne 9 pour le devis', assignee: 'Personne 1', due: null, excerpt: null }] }) });
      const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Mia Durand-Vasseur enverra le compte rendu.' };
      const preview = await app.call('providers.preview', input);
      const r = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
      expect(r.proposals).toEqual([]);
      expect(r.run.warnings.join(' | ')).toContain('« Personne 9 »');
      const needles = ['Personne 9', 'Relancer', 'devis', 'Mia Durand-Vasseur'];
      expect(runsWith(app, needles)).toEqual([]);
      expect((await app.call('providers.runs', { projectId })).find((x) => x.id === r.run.id)!.warnings).toEqual([
        'Élément 1 : citation absente ; vérifiez la justification avant de valider ; titre montré à l’envoi seulement, non conservé.',
        'Une proposition n’a pas été créée : la réponse y cite une étiquette que ce poste n’a pas posée ; titre et étiquette montrés à l’envoi seulement, non conservés.',
        'L’assistant n’a proposé aucune action.',
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('règle générale : un avertissement sans forme codée devient le code générique, jamais son texte (C2)', () => {
    const type = { key: 'action', label: 'Action', fields: [], roles: {} } as unknown as ObjectTypeDef;
    const read = parseMeetingActions(JSON.stringify({ actions: [{ title: 'Relancer Personne 9', excerpt: null }] }), type, { text: 'texte', part: 1 })!;
    // Avertissement ajouté hors du lecteur (ici par `withoutUnknownLabels`, sans forme codée), puis un second sans code.
    const filtered = withoutUnknownLabels(read, ['Personne 9'])!;
    const foreign: ParsedActions = { ...filtered, warnings: [...filtered.warnings, `Texte étranger qui cite ${PERSON}.`] };
    expect(keptWarningTexts(foreign, 1)).toEqual([
      'Élément 1 : citation absente ; vérifiez la justification avant de valider ; titre montré à l’envoi seulement, non conservé.',
      'Avertissement de lecture de la réponse : détail montré à l’envoi seulement, non conservé.',
      'Avertissement de lecture de la réponse : détail montré à l’envoi seulement, non conservé.',
    ]);
    // Avec le code donné par l'appelant pour la fin de liste (service : étiquette inconnue).
    const coded = padWarningCodes(filtered, { code: 'etiquette-inconnue', part: 2 })!;
    expect(keptWarningTexts(coded, 2)).toEqual([
      'Élément 1 de la partie 1 : citation absente ; vérifiez la justification avant de valider ; titre montré à l’envoi seulement, non conservé.',
      'Une proposition de la partie 2 n’a pas été créée : la réponse y cite une étiquette que ce poste n’a pas posée ; titre et étiquette montrés à l’envoi seulement, non conservés.',
    ]);
    expect(JSON.stringify(keptWarningTexts(foreign, 1))).not.toContain(PERSON);
    expect(JSON.stringify(keptWarningTexts(coded, 2))).not.toContain('Personne 9');
    // Un « code d'erreur » qui ne serait pas un code de Project OS n'est jamais recopié (M11).
    expect(codedWarningText({ code: 'valeurs-non-reprises', rank: 1, of: 2, error: `Responsable « ${PERSON} » refusé` })).toBe(
      'Action 1 sur 2 retenues de la réponse : valeurs non reprises (ERREUR) ; titre et détail montrés à l’envoi seulement, non conservés.',
    );
  });
});
