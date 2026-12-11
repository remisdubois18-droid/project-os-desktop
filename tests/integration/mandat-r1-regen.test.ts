/**
 * Mandat D-288, tranche r1-regen (RD-3g, UC-32) : « Régénérer le brouillon du compte rendu sans perdre les corrections »,
 * par les appels publics. La base de la fusion (texte de la dernière génération) est **durable** (`generated_sections`,
 * migration `meetings.0006`) : relue après fermeture de l'espace. Conflit : `CONFLICT`, rien n'est écrit, liste complète ;
 * résolutions section par section. L'opération transporte le texte retenu et la nouvelle base ; le rejeu les pose tels
 * quels, jamais une nouvelle fusion. Données fictives (Claire, Marie Martin).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, CaptureCallEnd, CaptureTransaction, ModuleContext } from '../../src/backend/modules/types';
import type { MinutesDraft } from '../../src/core/contracts/api/meetings';
import { SURVEYS_SECTION_KEY } from '../../src/core/meetings/minutes';
import { MeetingService } from '../../src/backend/modules/meetings/service';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { testEnv, type TestEnv } from '../helpers/backend';

const AT = '2026-12-09T10:00:00.000Z';

let env: TestEnv;
afterEach(() => env?.cleanup());

const contexts = new Map<string, ModuleContext>();

function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

function recorder(): { ends: CaptureCallEnd[]; hook: { onTransaction(t: CaptureTransaction): void; onCallEnd(e: CaptureCallEnd): void } } {
  const ends: CaptureCallEnd[] = [];
  return { ends, hook: { onTransaction: () => undefined, onCallEnd: (e) => ends.push(e) } };
}

function fixedApp(name: string): BackendApp {
  contexts.clear();
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Claire',
    modules: withContexts(),
    clock: () => new Date(AT),
  });
}

const body = (d: Pick<MinutesDraft, 'sections'>, key: string) => d.sections.find((s) => s.key === key)?.body;

/** Espace, projet, réunion avec « Planning » (sans note) puis « Recette métier » (deux lignes de notes), brouillon généré. */
async function prepare(a: BackendApp, dir = 'ws') {
  await a.call('workspace.create', { directory: join(env.workspacesDir, dir), name: 'Espace' });
  const projectId = (await a.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  const m = await a.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-08' });
  const planning = await a.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Planning' });
  const recette = await a.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Recette métier' });
  await a.call('meetings.updateAgendaPoint', { id: recette.id, notes: 'Déploiement lundi\nRecette par Marie' });
  const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });
  return { projectId, meetingId: m.meeting.id, planning, recette, draft };
}

/** Claire corrige « Déploiement lundi » en « Déploiement jeudi » dans « Faits et échanges » et enregistre. */
async function correct(a: BackendApp, meetingId: string, draft: MinutesDraft) {
  const faits = body(draft, 'faits')!;
  expect(faits).toContain('Déploiement lundi');
  return a.call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: [{ key: 'faits', body: faits.replace('Déploiement lundi', 'Déploiement jeudi') }] });
}

describe('régénération qui garde les corrections (RD-3g)', () => {
  it('correction enregistrée, note ajoutée, régénération : correction gardée, note reprise ; journal chiffré', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const { meetingId, planning, draft } = await prepare(a);
    const saved = await correct(a, meetingId, draft);
    await a.call('meetings.updateAgendaPoint', { id: planning.id, notes: 'Jalon reporté' });
    await a.call('meetings.addParticipant', { meetingId, name: 'Marie Martin' });

    const regen = await a.call('meetings.generateMinutes', { meetingId, expectedRev: saved.rev });
    expect(regen.rev).toBe(saved.rev + 1);
    expect(body(regen, 'faits')).toContain('Déploiement jeudi');
    expect(body(regen, 'faits')).not.toContain('Déploiement lundi');
    expect(body(regen, 'faits')).toContain('Jalon reporté');
    expect(body(regen, 'participants')).toContain('Marie Martin');
    expect(regen.regeneration).toEqual({ kept: [], merged: ['faits'], taken: ['participants'], added: [], removed: [] });
    expect(regen.regenerationBase).toBe(true);

    const hist = (await a.call('history.list', { entityId: meetingId })).filter((e) => e.action === 'meetings.minutes_generated');
    expect((hist[0]!.data as { summary: string }).summary).toContain('1 correction gardée, 1 section reprise');
    expect(hist[0]!.data).toMatchObject({ kept: 1, taken: 1, added: 0, removed: 0 });

    // L'empreinte de la source suit la génération : publication possible tout de suite.
    const v1 = await a.call('meetings.publishMinutes', { meetingId });
    expect(v1.version).toBe(1);
  });

  it('conflit : CONFLICT, rien n’est écrit, liste complète ; puis résolutions section par section : écriture', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const { meetingId, recette, draft } = await prepare(a);
    const p2 = await a.call('meetings.addParticipant', { meetingId, name: 'Paul' });
    const d2 = (await a.call('meetings.generateMinutes', { meetingId })) as MinutesDraft;
    const saved1 = await correct(a, meetingId, d2);
    const saved = await a.call('meetings.saveMinutesDraft', { meetingId, rev: saved1.rev, sections: [{ key: 'participants', body: 'Paul (excusé)' }] });
    // Marie Martin change la même phrase dans les notes du point ; un participant change aussi.
    await a.call('meetings.updateAgendaPoint', { id: recette.id, notes: 'Déploiement mardi\nRecette par Marie' });
    await a.call('meetings.updateParticipant', { id: p2.id, name: 'Paul Durand' });
    expect(draft.rev).toBeLessThan(saved.rev);

    const err = await a.call('meetings.generateMinutes', { meetingId, expectedRev: saved.rev }).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'CONFLICT' });
    const details = (err as { details: { rev: number; sections: { key: string; title: string; mine: string; theirs: string | null; base: string }[] } }).details;
    expect(details.rev).toBe(saved.rev);
    expect(details.sections.map((x) => x.key)).toEqual(['participants', 'faits']);
    const faitsConflict = details.sections.find((x) => x.key === 'faits')!;
    expect(faitsConflict).toMatchObject({ title: 'Faits et échanges' });
    expect(faitsConflict.mine).toContain('Déploiement jeudi');
    expect(faitsConflict.theirs).toContain('Déploiement mardi');
    expect(faitsConflict.base).toContain('Déploiement lundi');
    // Rien d'écrit : brouillon et révision identiques.
    const after = (await a.call('meetings.get', { meetingId })).minutesDraft!;
    expect(after.rev).toBe(saved.rev);
    expect(after.sections).toEqual(saved.sections);

    // Une résolution manquante : toujours CONFLICT, rien d'écrit.
    await expect(a.call('meetings.generateMinutes', { meetingId, expectedRev: saved.rev, resolutions: [{ key: 'faits', choice: 'mine' }] })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await a.call('meetings.get', { meetingId })).minutesDraft!.rev).toBe(saved.rev);

    const done = await a.call('meetings.generateMinutes', {
      meetingId,
      expectedRev: saved.rev,
      resolutions: [
        { key: 'faits', choice: 'mine' },
        { key: 'participants', choice: 'text', body: 'Paul Durand (excusé)' },
      ],
    });
    expect(done.rev).toBe(saved.rev + 1);
    expect(body(done, 'faits')).toContain('Déploiement jeudi');
    expect(body(done, 'participants')).toBe('Paul Durand (excusé)');

    // « Prendre le nouveau texte » sur une nouvelle divergence.
    const again = await a.call('meetings.saveMinutesDraft', { meetingId, rev: done.rev, sections: [{ key: 'faits', body: body(done, 'faits')!.replace('jeudi', 'vendredi') }] });
    await a.call('meetings.updateAgendaPoint', { id: recette.id, notes: 'Déploiement samedi\nRecette par Marie' });
    const theirs = await a.call('meetings.generateMinutes', { meetingId, expectedRev: again.rev, resolutions: [{ key: 'faits', choice: 'theirs' }] });
    expect(body(theirs, 'faits')).toContain('Déploiement samedi');
    expect(theirs.regeneration!.taken).toContain('faits');
  });

  it('expectedRev dépassée : CONFLICT « Le brouillon a été modifié entre-temps. », rien d’écrit', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const { meetingId, draft } = await prepare(a);
    const saved = await correct(a, meetingId, draft);
    await expect(a.call('meetings.generateMinutes', { meetingId, expectedRev: draft.rev })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: expect.stringContaining('Le brouillon a été modifié entre-temps.'),
    });
    expect((await a.call('meetings.get', { meetingId })).minutesDraft!.rev).toBe(saved.rev);
  });

  it('fermeture puis réouverture de l’espace entre la correction et la régénération : base relue, correction gardée', async () => {
    env = testEnv();
    let a = fixedApp('a');
    const { meetingId, planning, draft } = await prepare(a);
    const saved = await correct(a, meetingId, draft);
    a.dispose();
    a = fixedApp('a-bis');
    await a.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    await a.call('meetings.updateAgendaPoint', { id: planning.id, notes: 'Jalon reporté' });
    const regen = await a.call('meetings.generateMinutes', { meetingId, expectedRev: saved.rev });
    expect(body(regen, 'faits')).toContain('Déploiement jeudi');
    expect(body(regen, 'faits')).toContain('Jalon reporté');
  });

  it('brouillon ancien sans base : comportement d’aujourd’hui (tout est remplacé), puis la base existe', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const { meetingId, draft } = await prepare(a);
    await correct(a, meetingId, draft);
    a.currentSession!.db.run('UPDATE meeting_minutes_drafts SET generated_sections = NULL WHERE meeting_id = ?', meetingId);
    const old = (await a.call('meetings.get', { meetingId })).minutesDraft!;
    expect(old.regenerationBase).toBe(false);
    const regen = await a.call('meetings.generateMinutes', { meetingId });
    expect(body(regen, 'faits')).toContain('Déploiement lundi');
    expect(regen.regeneration).toBeUndefined();
    expect(regen.regenerationBase).toBe(true);
  });

  it('type de réunion changé : sections nouvelles ajoutées, anciennes non corrigées retirées, corrigée → « Garder / Retirer »', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const seed = (await a.call('projects.create', { name: 'Graine', methodKey: 'builtin.simple' })).id;
    const examples = await a.call('meetings.examples');
    const md = await a.call('methods.createDraft', { from: { key: 'builtin.simple', version: (await a.call('projects.get', { id: seed })).project.methodVersion }, key: 'user.types_r1', name: 'Types' });
    await a.call('methods.updateDraft', { key: md.key, version: md.version, definition: { ...md.definition, modules: { ...(md.definition.modules ?? {}), meetings: examples } } });
    await a.call('methods.publish', { key: md.key, version: md.version });
    const pid = (await a.call('projects.create', { name: 'Refonte', methodKey: md.key })).id;
    const m = await a.call('meetings.schedule', { projectId: pid, title: 'Copil', date: '2026-12-08', meetingType: 'pilotage' });
    const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const saved = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'ecarte', body: 'Proposition X écartée (Claire)' }] });
    await a.call('meetings.setMeetingType', { meetingId: m.meeting.id, meetingType: 'point_equipe' });

    const err = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id, expectedRev: saved.rev }).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'CONFLICT', details: { sections: [{ key: 'ecarte', theirs: null, mine: 'Proposition X écartée (Claire)' }] } });

    const kept = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id, expectedRev: saved.rev, resolutions: [{ key: 'ecarte', choice: 'mine' }] });
    const pointEquipe = examples.meetingTypes.find((t) => t.key === 'point_equipe')!;
    expect(kept.sections.map((x) => x.key)).toEqual([...pointEquipe.sections.map((x) => x.key), 'ecarte']);
    expect(kept.regeneration!.added).toEqual(expect.arrayContaining(['echanges', 'actions', 'a_clarifier']));
    expect(kept.regeneration!.removed).toEqual(expect.arrayContaining(['ordre_du_jour', 'points']));

    // « Retirer » : la section corrigée part.
    await a.call('meetings.setMeetingType', { meetingId: m.meeting.id, meetingType: 'pilotage' });
    await a.call('meetings.generateMinutes', { meetingId: m.meeting.id, resolutions: [{ key: 'ecarte', choice: 'theirs' }] });
    const d3 = (await a.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!;
    const s3 = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: d3.rev, sections: [{ key: 'ecarte', body: 'Encore écartée' }] });
    await a.call('meetings.setMeetingType', { meetingId: m.meeting.id, meetingType: 'point_equipe' });
    const removed = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id, expectedRev: s3.rev, resolutions: [{ key: 'ecarte', choice: 'remove' }] });
    expect(removed.sections.map((x) => x.key)).toEqual(pointEquipe.sections.map((x) => x.key));
  });

  it('section « Sondages » : règle d’aujourd’hui, remise telle quelle en fin, hors fusion', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const { meetingId, draft } = await prepare(a);
    const withSurveys = await a.call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'Sondage : 3 réponses' }] });
    const saved = await correct(a, meetingId, withSurveys);
    const regen = await a.call('meetings.generateMinutes', { meetingId, expectedRev: saved.rev });
    expect(regen.sections.at(-1)).toMatchObject({ key: SURVEYS_SECTION_KEY, body: 'Sondage : 3 réponses' });
    expect(body(regen, 'faits')).toContain('Déploiement jeudi');
    expect(regen.regeneration!.kept).not.toContain(SURVEYS_SECTION_KEY);
  });

  it('paramètres transportés envoyés par l’appelant à l’origine : refus', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const { meetingId, draft } = await prepare(a);
    const sections = draft.sections.map((x) => ({ ...x }));
    await expect(a.call('meetings.generateMinutes', { meetingId, mergedSections: sections })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(a.call('meetings.generateMinutes', { meetingId, generatedSections: sections })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await a.call('meetings.get', { meetingId })).minutesDraft!.rev).toBe(draft.rev);
  });

  it('projet clôturé (FORBIDDEN, refus du noyau), réunion annulée (IMMUTABLE) : refus d’aujourd’hui, rien d’écrit', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const { projectId, meetingId, draft } = await prepare(a);
    const p = await a.call('projects.get', { id: projectId });
    await a.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Terminé' });
    await expect(a.call('meetings.generateMinutes', { meetingId, expectedRev: draft.rev })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('clôturé') });
    expect((await a.call('meetings.get', { meetingId })).minutesDraft!.rev).toBe(draft.rev);

    const pid2 = (await a.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
    const m2 = await a.call('meetings.schedule', { projectId: pid2, title: 'Point', date: '2026-12-08' });
    const d2 = await a.call('meetings.generateMinutes', { meetingId: m2.meeting.id });
    await a.call('items.transition', { id: m2.meeting.id, rev: m2.meeting.rev, to: 'annulee' });
    await expect(a.call('meetings.generateMinutes', { meetingId: m2.meeting.id, expectedRev: d2.rev })).rejects.toMatchObject({
      code: 'IMMUTABLE',
      message: 'Cette réunion est annulée : son contenu n’est plus modifiable.',
    });
    expect((await a.call('meetings.get', { meetingId: m2.meeting.id })).minutesDraft!.rev).toBe(d2.rev);
  });

  it('bornes du transport tenues à l’origine : section trop longue → refus clair, rien d’écrit (jamais une opération refusée au rejeu)', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const { meetingId, planning, recette, draft } = await prepare(a);
    await a.call('meetings.updateNotes', { meetingId, generalNotes: 'n'.repeat(99_000) });
    await a.call('meetings.updateAgendaPoint', { id: planning.id, notes: 'p'.repeat(60_000) });
    await a.call('meetings.updateAgendaPoint', { id: recette.id, notes: 'r'.repeat(60_000) });
    await expect(a.call('meetings.generateMinutes', { meetingId, expectedRev: draft.rev })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('« Faits et échanges » dépasse 200'),
    });
    expect((await a.call('meetings.get', { meetingId })).minutesDraft!.rev).toBe(draft.rev);
  });
});

describe('marque du texte parlé gardée quand la régénération garde l’ancien texte (relance 1, B2)', () => {
  /** Marque posée comme par une génération en mode « texte parlé » (écriture directe, comme `f1a-montage.ts`). */
  const markSpoken = (a: BackendApp, meetingId: string) =>
    a.currentSession!.db.run("UPDATE meeting_minutes_choice SET drafted_mode = 'transcription', drafted_spoken = 1 WHERE meeting_id = ?", meetingId);

  async function scenario(team: boolean) {
    env = testEnv();
    const a = fixedApp('a');
    const { projectId, meetingId, recette, draft } = await prepare(a);
    if (team) await a.call('access.enableTeam', { confirm: true, accountName: 'Claire' });
    markSpoken(a, meetingId);
    // Claire corrige le texte (qui portait le texte parlé) ; la réunion change la même phrase ; mode « notes ».
    const saved = await correct(a, meetingId, draft);
    await a.call('meetings.updateAgendaPoint', { id: recette.id, notes: 'Déploiement mardi\nRecette par Marie' });
    const regen = await a.call('meetings.generateMinutes', { meetingId, expectedRev: saved.rev, resolutions: [{ key: 'faits', choice: 'mine' }] });
    expect(body(regen, 'faits')).toContain('Déploiement jeudi');
    // La marque reste : ni le fichier du projet ni la copie d'un invité n'emportent ce brouillon.
    expect((await a.call('meetings.minutesSource', { meetingId })).draftBase).toMatchObject({ mode: 'notes', spokenIncluded: true });
    expect(collectProject(a.currentSession!.db, BACKEND_MODULES, projectId).notCarried.meeting_minutes_drafts).toBe(1);
    expect(new MeetingService(a.currentSession!).guestDocument(meetingId)!.minutesDraft).toBeNull();

    // Régénération qui ne garde plus rien de l'ancien texte (« Prendre le nouveau texte ») : la marque suit la génération.
    const again = await a.call('meetings.saveMinutesDraft', { meetingId, rev: regen.rev, sections: [{ key: 'faits', body: body(regen, 'faits')!.replace('jeudi', 'vendredi') }] });
    await a.call('meetings.updateAgendaPoint', { id: recette.id, notes: 'Déploiement samedi\nRecette par Marie' });
    await a.call('meetings.generateMinutes', { meetingId, expectedRev: again.rev, resolutions: [{ key: 'faits', choice: 'theirs' }] });
    expect((await a.call('meetings.minutesSource', { meetingId })).draftBase).toMatchObject({ spokenIncluded: false });
    expect(collectProject(a.currentSession!.db, BACKEND_MODULES, projectId).notCarried.meeting_minutes_drafts ?? 0).toBe(0);
  }

  it('espace individuel : « Garder ma correction » garde la marque', async () => {
    await scenario(false);
  });

  it('espace d’équipe (mode forcé à « notes ») : même chemin, marque gardée', async () => {
    await scenario(true);
  });
});

describe('rejeu : texte retenu et nouvelle base posés tels quels, jamais une nouvelle fusion', () => {
  it('opération captée : mergedSections, generatedSections, expectedRev ré-ancrée ; rejeu sur un second espace à l’identique', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws-a'), name: 'Équipe' });
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const projectId = (await a.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
    const claire = (await a.call('access.enableTeam', { confirm: true, accountName: 'Claire' })).currentAccount!;
    const m = await a.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-08' });
    const meetingId = m.meeting.id;
    const planning = await a.call('meetings.addAgendaPoint', { meetingId, title: 'Planning' });
    const recette = await a.call('meetings.addAgendaPoint', { meetingId, title: 'Recette métier' });
    await a.call('meetings.updateAgendaPoint', { id: recette.id, notes: 'Déploiement lundi\nRecette par Marie' });
    const draft = await a.call('meetings.generateMinutes', { meetingId });
    const saved = await correct(a, meetingId, draft);
    await a.call('meetings.updateAgendaPoint', { id: planning.id, notes: 'Jalon reporté' });
    const regen = await a.call('meetings.generateMinutes', { meetingId, expectedRev: saved.rev });

    const genEnds = r.ends.filter((e) => e.method === 'meetings.generateMinutes');
    expect(genEnds).toHaveLength(2);
    const p = genEnds[1]!.params as { expectedRev: number; mergedSections: { key: string; body: string }[]; generatedSections: { key: string; body: string }[] };
    expect(p.expectedRev).toBe(saved.rev);
    expect(p.mergedSections.map((x) => ({ key: x.key, body: x.body }))).toEqual(regen.sections.map((x) => ({ key: x.key, body: x.body })));
    expect(p.generatedSections.find((x) => x.key === 'faits')!.body).toContain('Déploiement lundi');

    const ops = r.ends
      .filter((e) => e.uncaptured === null && ['projects.create', 'meetings.schedule', 'meetings.addAgendaPoint', 'meetings.updateAgendaPoint', 'meetings.generateMinutes', 'meetings.saveMinutesDraft'].includes(e.method))
      .map((e) => ({ id: e.operationId, method: e.method, params: e.params, createdIds: e.createdIds, accountId: claire.id, accountName: claire.name, at: AT }));
    const b = fixedApp('b');
    await b.call('workspace.create', { directory: join(env.workspacesDir, 'ws-b'), name: 'Équipe' });
    const syncB = contexts.get('sync')!;
    for (const op of ops) expect(await syncB.capture.replay(op), op.method).toMatchObject({ ok: true });
    const draftB = (await b.call('meetings.get', { meetingId })).minutesDraft!;
    expect(draftB.rev).toBe(regen.rev);
    expect(draftB.sections).toEqual(regen.sections);
    // Journal concordant : même résumé qu'à l'origine.
    const histA = (await a.call('history.list', { entityId: meetingId })).filter((e) => e.action === 'meetings.minutes_generated').map((e) => (e.data as { summary: string }).summary);
    const histB = (await b.call('history.list', { entityId: meetingId })).filter((e) => e.action === 'meetings.minutes_generated').map((e) => (e.data as { summary: string }).summary);
    expect(histB).toEqual(histA);

    // La base posée par le rejeu sert à la régénération suivante au poste B (correction gardée).
    const s2 = await b.call('meetings.saveMinutesDraft', { meetingId, rev: draftB.rev, sections: [{ key: 'faits', body: body(draftB, 'faits')!.replace('Recette par Marie', 'Recette par Marie Martin') }] });
    const regenB = await b.call('meetings.generateMinutes', { meetingId, expectedRev: s2.rev });
    expect(body(regenB, 'faits')).toContain('Recette par Marie Martin');
    expect(body(regenB, 'faits')).toContain('Déploiement jeudi');
  });

  it('texte transporté posé tel quel (aucune refusion) ; révision divergée : refus ; opération ancienne : régénération comme avant', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const { meetingId, draft } = await prepare(a);
    const claire = (await a.call('access.enableTeam', { confirm: true, accountName: 'Claire' })).currentAccount!;
    const saved = await correct(a, meetingId, draft);
    const sync = contexts.get('sync')!;
    const op = (id: string, params: Record<string, unknown>) => ({ id, method: 'meetings.generateMinutes', params: { meetingId, ...params }, createdIds: [], accountId: claire.id, accountName: claire.name, at: AT, source: 'received' as const });

    // Texte qu'aucune fusion ne produirait : posé tel quel, avec sa base.
    const transported = saved.sections.map((x) => ({ ...x, body: x.key === 'faits' ? 'Texte retenu transporté' : x.body }));
    const generated = saved.sections.map((x) => ({ ...x, body: x.key === 'faits' ? 'Base transportée' : x.body }));
    expect(await sync.capture.replay(op('op-transportee', { expectedRev: saved.rev, mergedSections: transported, generatedSections: generated }))).toMatchObject({ ok: true });
    const posed = (await a.call('meetings.get', { meetingId })).minutesDraft!;
    expect(posed.rev).toBe(saved.rev + 1);
    expect(body(posed, 'faits')).toBe('Texte retenu transporté');

    // Révision divergée mais texte déjà présent : effet tenu, l'événement de l'origine est reproduit.
    const countGen = async () => (await a.call('history.list', { entityId: meetingId })).filter((e) => e.action === 'meetings.minutes_generated').length;
    const before = await countGen();
    expect(await sync.capture.replay(op('op-deja-tenue', { expectedRev: saved.rev, mergedSections: transported, generatedSections: generated }))).toMatchObject({ ok: true });
    expect(await countGen()).toBe(before + 1);
    expect((await a.call('meetings.get', { meetingId })).minutesDraft!.rev).toBe(posed.rev);

    // Révision divergée : refus, rien d'écrit.
    const diverged = await sync.capture.replay(op('op-divergente', { expectedRev: saved.rev, mergedSections: saved.sections, generatedSections: generated }));
    expect(diverged.ok).toBe(false);
    expect(body((await a.call('meetings.get', { meetingId })).minutesDraft!, 'faits')).toBe('Texte retenu transporté');

    // La base posée est bien celle transportée : « mien » ≠ base, « leur » ≠ base → conflit au geste suivant.
    await expect(a.call('meetings.generateMinutes', { meetingId, expectedRev: posed.rev })).rejects.toMatchObject({ code: 'CONFLICT' });

    // Opération ancienne, sans paramètres transportés : régénération comme aujourd'hui (tout remplacé).
    expect(await sync.capture.replay(op('op-ancienne', {}))).toMatchObject({ ok: true });
    const old = (await a.call('meetings.get', { meetingId })).minutesDraft!;
    expect(body(old, 'faits')).toContain('Déploiement lundi');
  });
});
