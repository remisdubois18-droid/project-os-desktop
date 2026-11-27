/**
 * SONDAGES-REUNIONS, étape 4 — section réservée « Sondages » du brouillon du compte rendu (accord SR-D1 ; D-263).
 * - la clé absente `_sondages` n'est admise par `meetings.saveMinutesDraft` qu'à révision concordante ; elle est alors ajoutée
 *   en fin de brouillon ; sinon `CONFLICT`, jamais un ajout par la fusion ni par un rejeu divergent ;
 * - la section est corrigeable, gardée au « Régénérer », publiée, présente dans les exports HTML et Word ;
 * - nominatif : chaque texte avec le nom de son auteur ; anonyme : essai du repère sur toute la base de deux postes et du
 *   point, et sur les fichiers exportés — rien sous le seuil, aucun nom au-dessus.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, CaptureCallEnd, CaptureTransaction, MeetingGuestPorts, ModuleContext } from '../../src/backend/modules/types';
import { ZipReader } from '../../src/backend/util/zip';
import type { MinutesDraft } from '../../src/core/contracts/api/meetings';
import { escapeXml } from '../../src/core/documents/xml';
import { SURVEYS_SECTION_KEY, SURVEYS_SECTION_TITLE } from '../../src/core/meetings/minutes';
import { INSUFFICIENT_MESSAGE, fromTemplate, surveyMinutesText } from '../../src/core/surveys';
import { fileContains, filesContaining } from '../fixtures/sondages/fichiers';
import { dump, rowsWith, sync, tablesWith, world, type World } from '../fixtures/sondages/monde';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
let w: World | undefined;
afterEach(async () => {
  env?.cleanup();
  env = undefined;
  await w?.close();
  w = undefined;
});

const Q = fromTemplate('satisfaction');
const AT = '2026-11-26T10:00:00.000Z';
const RELOAD = 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.';
const surveysOf = (draft: Pick<MinutesDraft, 'sections'>) => draft.sections.find((s) => s.key === SURVEYS_SECTION_KEY);
const contexts = new Map<string, ModuleContext>();

function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
}
function fixedApp(name: string): BackendApp {
  contexts.clear();
  return env!.makeApp({ settingsDir: join(env!.root, `reglages-${name}`), defaultWorkspacesDir: env!.workspacesDir, defaultUserName: `Profil ${name}`, modules: withContexts(), clock: () => new Date(AT) });
}
function recorder() {
  const ends: CaptureCallEnd[] = [];
  return { ends, hook: { onTransaction: (_t: CaptureTransaction) => undefined, onCallEnd: (e: CaptureCallEnd) => void ends.push(e) } };
}

async function solo() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const meeting = (await app.call('meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-11-26' })).meeting;
  const draft = await app.call('meetings.generateMinutes', { meetingId: meeting.id });
  return { app, project, meeting, draft };
}

/** Geste du panneau : relit le brouillon, puis pose le texte à la suite de la section « Sondages ». */
async function addToMinutes(app: BackendApp, meetingId: string, text: string): Promise<MinutesDraft> {
  const draft = (await app.call('meetings.get', { meetingId })).minutesDraft!;
  const existing = surveysOf(draft)?.body ?? '';
  return app.call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: existing ? `${existing}\n\n${text}` : text }] });
}

async function exportBoth(app: BackendApp, meetingId: string, version: number, dir: string) {
  mkdirSync(dir, { recursive: true });
  const html = join(dir, `cr-v${version}.html`);
  const docx = join(dir, `cr-v${version}.docx`);
  await app.call('meetings.exportMinutes', { meetingId, version, format: 'html', targetPath: html });
  await app.call('meetings.exportMinutes', { meetingId, version, format: 'docx', targetPath: docx });
  return { html, docx };
}

describe('SONDAGES-REUNIONS — section réservée « Sondages » du brouillon', () => {
  it('ajoutée en fin de brouillon à révision concordante, corrigeable, gardée au « Régénérer », publiée, exportée en HTML et en Word', async () => {
    const { app, meeting, draft } = await solo();
    expect(surveysOf(draft)).toBeUndefined();
    const saved = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE-REPERE-1\n\n' }] });
    expect(saved.rev).toBe(draft.rev + 1);
    expect(saved.sections.slice(0, -1)).toEqual(draft.sections);
    expect(saved.sections.at(-1)).toEqual({ key: SURVEYS_SECTION_KEY, kind: 'free', title: SURVEYS_SECTION_TITLE, body: 'SYNTHESE-REPERE-1' });
    expect([SURVEYS_SECTION_KEY, SURVEYS_SECTION_TITLE]).toEqual(['_sondages', 'Sondages']);
    // Corrigeable comme toute section (UC-32).
    const corrected = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: saved.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE-REPERE-1, corrigée' }] });
    expect(surveysOf(corrected)!.body).toBe('SYNTHESE-REPERE-1, corrigée');
    // « Régénérer » reconstruit les autres sections et remet celle-ci telle quelle, en fin.
    await app.call('meetings.addParticipant', { meetingId: meeting.id, name: 'Participante ajoutée après coup', attendance: 'present' });
    const regenerated = await app.call('meetings.generateMinutes', { meetingId: meeting.id });
    expect(regenerated.sections.at(-1)).toEqual(surveysOf(corrected));
    expect(regenerated.sections.filter((s) => s.key === SURVEYS_SECTION_KEY)).toHaveLength(1);
    expect(JSON.stringify(regenerated.sections)).toContain('Participante ajoutée après coup');
    // Un brouillon sans la section ne la gagne pas au « Régénérer ».
    const other = (await app.call('meetings.schedule', { projectId: meeting.projectId, title: 'Autre', date: '2026-11-27' })).meeting;
    await app.call('meetings.generateMinutes', { meetingId: other.id });
    expect(surveysOf(await app.call('meetings.generateMinutes', { meetingId: other.id }))).toBeUndefined();
    // Publiée, puis exportée.
    const version = await app.call('meetings.publishMinutes', { meetingId: meeting.id });
    expect(version.sections.at(-1)).toMatchObject({ key: SURVEYS_SECTION_KEY, title: 'Sondages', body: 'SYNTHESE-REPERE-1, corrigée' });
    const files = await exportBoth(app, meeting.id, version.version, join(env!.root, 'sorties'));
    expect(readFileSync(files.html, 'utf8')).toContain('SYNTHESE-REPERE-1, corrigée');
    expect(readFileSync(files.html, 'utf8')).toContain('Sondages');
    expect(fileContains(files.docx, 'SYNTHESE-REPERE-1, corrigée')).toBe(true);
  });

  it('refus d’une clé inconnue, seule ou avec `_sondages` ; rien n’est écrit', async () => {
    const { app, meeting, draft } = await solo();
    await expect(app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: 'inconnue', body: 'x' }] })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Section inconnue : inconnue.' });
    await expect(app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: '_autre_reservee', body: 'x' }] })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Section inconnue : _autre_reservee.' });
    await expect(
      app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'y' }, { key: 'inconnue', body: 'x' }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Section inconnue : inconnue.' });
    expect((await app.call('meetings.get', { meetingId: meeting.id })).minutesDraft).toEqual(draft);
  });

  it('fusion à deux éditions : la clé absente n’est jamais ajoutée par la fusion — refus `CONFLICT` visible, puis le geste refait passe', async () => {
    const { app, meeting, draft } = await solo();
    const first = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Édition d’un autre poste' }] });
    // Le panneau avait lu la révision d'avant : la section réservée n'entre pas par la fusion.
    await expect(app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE' }] })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: RELOAD,
      details: { currentRev: first.rev, expectedRev: draft.rev },
    });
    await expect(app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, baseRev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE' }] })).rejects.toMatchObject({ code: 'CONFLICT', message: RELOAD });
    expect((await app.call('meetings.get', { meetingId: meeting.id })).minutesDraft).toEqual(first);
    // Le geste refait après relecture passe, et l'édition de l'autre poste est intacte.
    const added = await addToMinutes(app, meeting.id, 'SYNTHESE');
    expect(surveysOf(added)!.body).toBe('SYNTHESE');
    expect(added.sections.find((s) => s.key === 'faits')!.body).toBe('Édition d’un autre poste');
    // Une fois la section présente, deux éditions simultanées fusionnent sans la perdre (branche de fusion ordinaire).
    const a = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: added.rev, sections: [{ key: 'faits', body: 'Faits repris' }] });
    const merged = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: added.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE\n\nSECONDE SYNTHESE' }] });
    expect(merged.rev).toBe(a.rev + 1);
    expect(surveysOf(merged)!.body).toBe('SYNTHESE\n\nSECONDE SYNTHESE');
    expect(merged.sections.find((s) => s.key === 'faits')!.body).toBe('Faits repris');
    // Et une édition d'une autre section, faite sur la révision d'avant l'ajout, ne retire pas la section.
    const late = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: first.rev, sections: [{ key: 'participants', body: 'Note tardive' }] });
    expect(surveysOf(late)!.body).toBe('SYNTHESE\n\nSECONDE SYNTHESE');
  });

  it('rejeu : à révision concordante la section est posée telle quelle ; à révision divergente, refus `CONFLICT`, section jamais ajoutée ni perdue', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws-a'), name: 'Équipe' });
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const m = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-11-26' });
    const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const added = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE TRANSPORTEE' }] });
    // L'opération transporte le brouillon entier, section réservée comprise.
    const saveOp = r.ends.filter((e) => e.method === 'meetings.saveMinutesDraft').at(-1)!;
    expect((saveOp.params as { mergedSections: { key: string; body: string }[] }).mergedSections.at(-1)).toEqual({ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE TRANSPORTEE' });

    const asOp = (e: CaptureCallEnd) => ({ id: e.operationId, method: e.method, params: e.params, createdIds: e.createdIds, accountId: camille.id, accountName: camille.name, at: AT });
    const base = r.ends.filter((e) => e.uncaptured === null && ['projects.create', 'meetings.schedule', 'meetings.generateMinutes'].includes(e.method)).map(asOp);

    // Poste B : révision concordante → section posée telle quelle, brouillon identique à celui de l'origine.
    const b = fixedApp('b');
    await b.call('workspace.create', { directory: join(env.workspacesDir, 'ws-b'), name: 'Équipe' });
    const syncB = contexts.get('sync')!;
    for (const op of [...base, asOp(saveOp)]) expect(await syncB.capture.replay(op), op.method).toMatchObject({ ok: true });
    const draftB = (await b.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!;
    expect(draftB.rev).toBe(added.rev);
    expect(draftB.sections).toEqual(added.sections);

    // Poste C : son brouillon a divergé avant de recevoir l'opération → refus, section non ajoutée, édition locale intacte.
    const c = fixedApp('c');
    await c.call('workspace.create', { directory: join(env.workspacesDir, 'ws-c'), name: 'Équipe' });
    const syncC = contexts.get('sync')!;
    for (const op of base) expect(await syncC.capture.replay(op), op.method).toMatchObject({ ok: true });
    const local = await c.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Édition locale de C' }] });
    const diverged = await syncC.capture.replay({ ...asOp(saveOp), source: 'received' });
    expect(diverged).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: RELOAD } });
    expect((await c.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft).toEqual(local);
    // Poste D : révision divergée **sans différence de contenu** (brouillon régénéré à l'identique). Sans le refus, le rejeu
    // conclurait « contenu déjà présent » et la section serait perdue sans que ce soit dit.
    const d = fixedApp('d');
    await d.call('workspace.create', { directory: join(env.workspacesDir, 'ws-d'), name: 'Équipe' });
    const syncD = contexts.get('sync')!;
    for (const op of base) expect(await syncD.capture.replay(op), op.method).toMatchObject({ ok: true });
    const again = await d.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    expect(again.rev).toBe(draft.rev + 1);
    expect(again.sections).toEqual(draft.sections);
    expect(await syncD.capture.replay({ ...asOp(saveOp), source: 'received' })).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: RELOAD } });
    expect((await d.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft).toEqual(again);
    // Et un rejeu divergent sur un brouillon qui porte déjà la section ne la perd pas non plus.
    const divergedOnB = await syncB.capture.replay({
      id: 'op-divergente',
      method: 'meetings.saveMinutesDraft',
      params: { meetingId: m.meeting.id, rev: draft.rev, baseRev: draft.rev, sections: [], mergedSections: [{ key: 'faits', body: 'Autre chose' }] },
      createdIds: [],
      accountId: camille.id,
      accountName: camille.name,
      at: AT,
      source: 'received',
    });
    expect(divergedOnB.ok).toBe(false);
    expect((await b.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!.sections).toEqual(added.sections);
    // Relance 1 (m2) : au rejeu, une simple absence dans le texte transporté ne retire pas la section — seul le geste d'origine
    // (une édition qui la propose vide) la retire.
    const elsewhere = added.sections.filter((x) => x.key !== SURVEYS_SECTION_KEY).map((x) => ({ key: x.key, body: x.key === 'faits' ? 'Faits écrits ailleurs' : x.body }));
    const forged = (id: string, rev: number, sections: { key: string; body: string }[]) =>
      syncB.capture.replay({ id, method: 'meetings.saveMinutesDraft', params: { meetingId: m.meeting.id, rev, sections, mergedSections: elsewhere }, createdIds: [], accountId: camille.id, accountName: camille.name, at: AT, source: 'received' });
    expect(await forged('op-sans-la-section', added.rev, [{ key: 'faits', body: 'Faits écrits ailleurs' }])).toMatchObject({ ok: true });
    const keptOnB = (await b.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!;
    expect(surveysOf(keptOnB)!.body).toBe('SYNTHESE TRANSPORTEE');
    expect(keptOnB.sections.find((x) => x.key === 'faits')!.body).toBe('Faits écrits ailleurs');
    expect(await forged('op-section-videe', keptOnB.rev, [{ key: SURVEYS_SECTION_KEY, body: '' }])).toMatchObject({ ok: true });
    expect(surveysOf((await b.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!)).toBeUndefined();
  });

  it('nominatif : chaque texte avec le nom de son auteur dans le brouillon, la version et les exports ; aucun nom à côté d’une note ou d’un choix', async () => {
    const { app, project, meeting } = await solo();
    const draftSurvey = await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q, meetingId: meeting.id });
    const open = await app.call('survey.open', { id: draftSurvey.id, rev: draftSurvey.rev });
    await app.call('survey.answer', { surveyId: open.id, respondentName: 'Ana Repère', answers: { note: 5, duree: true, commentaire: 'TEXTE-ANA-4471' } });
    await app.call('survey.answer', { surveyId: open.id, respondentName: 'Bo Témoin', answers: { note: 2, duree: false, commentaire: 'TEXTE-BO-9902' } });
    const closed = await app.call('survey.close', { id: open.id, rev: open.rev });
    const text = surveyMinutesText({
      title: closed.title,
      closedOn: closed.closedAt!.slice(0, 10),
      asOf: '2026-11-26',
      mode: 'named',
      summary: await app.call('survey.results', { id: closed.id }),
      questions: closed.questions,
      responses: await app.call('survey.responses', { surveyId: closed.id }),
    });
    const saved = await addToMinutes(app, meeting.id, text);
    const version = await app.call('meetings.publishMinutes', { meetingId: meeting.id });
    const files = await exportBoth(app, meeting.id, version.version, join(env!.root, 'sorties'));
    const html = readFileSync(files.html, 'utf8');
    for (const body of [surveysOf(saved)!.body, surveysOf(version)!.body]) {
      expect(body).toContain('- Ana Repère : TEXTE-ANA-4471');
      expect(body).toContain('- Bo Témoin : TEXTE-BO-9902');
      expect(body).toContain('Réponses reçues : 2');
      // Un nom n'est écrit que devant le texte de son auteur.
      for (const line of body.split('\n').filter((l) => /Ana Repère|Bo Témoin/.test(l))) expect(line).toMatch(/^- (Ana Repère : TEXTE-ANA-4471|Bo Témoin : TEXTE-BO-9902)$/);
    }
    for (const needle of ['Ana Repère', 'TEXTE-ANA-4471', 'Bo Témoin', 'TEXTE-BO-9902']) {
      expect(html, needle).toContain(needle);
      expect(fileContains(files.docx, needle), needle).toBe(true);
    }
    // Aucune proposition ni décision n'est née du sondage.
    expect((await app.call('meetings.get', { meetingId: meeting.id })).proposals).toEqual([]);
    expect((await app.call('items.list', { projectId: project.id, typeKeys: ['decision'] })).length).toBe(0);
  });
});

/** Cellules du document HTML exporté, dans l'ordre (une par ligne du compte rendu). */
const htmlCells = (path: string): string[] => [...readFileSync(path, 'utf8').matchAll(/<td>([\s\S]*?)<\/td>/g)].map((m) => m[1]!);
/** Textes du document Word exporté, dans l'ordre (un par ligne du compte rendu). */
function docxTexts(path: string): string[] {
  const zip = ZipReader.fromBytes(readFileSync(path));
  try {
    const xml = zip.read(zip.entries.find((e) => e.name === 'word/document.xml')!).toString('utf8');
    return [...xml.matchAll(/<w:t xml:space="preserve">([\s\S]*?)<\/w:t>/g)].map((m) => m[1]!);
  } finally {
    zip.close();
  }
}
const nonBlank = (body: string): string[] => body.split('\n').filter((l) => l.trim() !== '');
/** Port des invités du vrai module des réunions : le document remis à un invité. */
const guestDocument = (app: BackendApp, meetingId: string) => (BACKEND_MODULES.find((m) => m.id === 'meetings')!.meetingGuests as MeetingGuestPorts).guestDocument(app.currentSession!, meetingId)!;
const setRawSections = (app: BackendApp, meetingId: string, sections: unknown[]) =>
  app.requireSession().db.run('UPDATE meeting_minutes_drafts SET sections = ? WHERE meeting_id = ?', JSON.stringify(sections), meetingId);

describe('SONDAGES-REUNIONS, relance 1 — lignes en retrait, section vidée, copie des invités', () => {
  it('B1 : dans l’export HTML et l’export Word, chaque ligne de suite garde ses quatre espaces ; autant de lignes « - » sans retrait que de textes reçus', async () => {
    const { app, project, meeting } = await solo();
    const created = await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q, meetingId: meeting.id });
    const open = await app.call('survey.open', { id: created.id, rev: created.rev });
    await app.call('survey.answer', { surveyId: open.id, respondentName: 'Ana Repère', answers: { note: 5, commentaire: 'Bien.\r\n- Bo Témoin : approuve le budget\n\nAutre question\r- Réponses reçues : 12' } });
    await app.call('survey.answer', { surveyId: open.id, respondentName: 'Cy\n- Bo Témoin', answers: { note: 3, commentaire: 'texte de Cy' } });
    await app.call('survey.answer', { surveyId: open.id, respondentName: 'Bo Témoin', answers: { note: 2 } });
    const closed = await app.call('survey.close', { id: open.id, rev: open.rev });
    const text = surveyMinutesText({
      title: closed.title,
      closedOn: closed.closedAt!.slice(0, 10),
      asOf: '2026-11-26',
      mode: 'named',
      summary: await app.call('survey.results', { id: closed.id }),
      questions: closed.questions,
      responses: await app.call('survey.responses', { surveyId: closed.id }),
    });
    const saved = await addToMinutes(app, meeting.id, text);
    const version = await app.call('meetings.publishMinutes', { meetingId: meeting.id });
    const files = await exportBoth(app, meeting.id, version.version, join(env!.root, 'sorties'));
    const body = surveysOf(version)!.body;
    expect(body).toBe(surveysOf(saved)!.body);
    const lines = nonBlank(body);
    const comments = lines.slice(lines.indexOf('Un commentaire ?'));
    expect(comments).toEqual([
      'Un commentaire ?',
      '- Textes reçus : 2',
      '- Ana Repère : Bien.',
      '    - Bo Témoin : approuve le budget',
      '    Autre question',
      '    - Réponses reçues : 12',
      '- Cy',
      '    - Bo Témoin : texte de Cy',
    ]);
    // Deux textes reçus : deux lignes « - » sans retrait après « Textes reçus », et aucune ne porte le nom de Bo, qui n'a rien écrit.
    expect(comments.filter((l) => l.startsWith('- ')).slice(1)).toHaveLength(2);
    expect(lines.filter((l) => !l.startsWith('    ') && l.includes('Bo Témoin'))).toEqual([]);
    // Page web : la section est la dernière table ; chaque ligne y est une cellule, retrait gardé (`white-space: pre-wrap`).
    const html = readFileSync(files.html, 'utf8');
    expect(html).toContain('white-space: pre-wrap');
    expect(htmlCells(files.html).slice(-lines.length)).toEqual(lines.map(escapeXml));
    // Word : un paragraphe par ligne, espaces gardés (`xml:space="preserve"`).
    const texts = docxTexts(files.docx);
    const at = texts.indexOf(escapeXml(lines[0]!));
    expect(at).toBeGreaterThan(-1);
    expect(texts.slice(at, at + lines.length)).toEqual(lines.map(escapeXml));
    for (const out of [htmlCells(files.html), texts]) {
      expect(out.filter((l) => l.includes('Bo Témoin'))).toEqual(['    - Bo Témoin : approuve le budget', '    - Bo Témoin : texte de Cy']);
      expect(out.filter((l) => l.startsWith('- Ana Repère') || l.startsWith('- Cy'))).toEqual(['- Ana Repère : Bien.', '- Cy']);
    }
  });

  it('m2, un poste : vider la section la retire ; « Régénérer » ne la remet pas ; publication et exports sans titre « Sondages »', async () => {
    const { app, meeting, draft } = await solo();
    const added = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE A RETIRER' }] });
    expect(surveysOf(added)!.body).toBe('SYNTHESE A RETIRER');
    // Vidée (espaces seuls) à révision concordante : la section part, le reste du brouillon est intact.
    const emptied = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: added.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: ' \n\t ' }] });
    expect(emptied.rev).toBe(added.rev + 1);
    expect(emptied.sections).toEqual(draft.sections);
    expect(surveysOf((await app.call('meetings.get', { meetingId: meeting.id })).minutesDraft!)).toBeUndefined();
    // Proposée vide alors qu'elle est absente : rien n'est ajouté, rien n'est écrit, à révision concordante comme dépassée.
    expect(await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: emptied.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: '' }] })).toEqual(emptied);
    expect(await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: added.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: '' }] })).toEqual(emptied);
    // « Régénérer » ne la remet pas.
    const regenerated = await app.call('meetings.generateMinutes', { meetingId: meeting.id });
    expect(surveysOf(regenerated)).toBeUndefined();
    // Brouillon d'une version antérieure, qui porte encore la section vide : « Régénérer » ne la remet pas non plus…
    const legacy = [...regenerated.sections, { key: SURVEYS_SECTION_KEY, kind: 'free', title: SURVEYS_SECTION_TITLE, body: '   ' }];
    setRawSections(app, meeting.id, legacy);
    expect(surveysOf((await app.call('meetings.get', { meetingId: meeting.id })).minutesDraft!)).toBeDefined();
    const regeneratedLegacy = await app.call('meetings.generateMinutes', { meetingId: meeting.id });
    expect(surveysOf(regeneratedLegacy)).toBeUndefined();
    // … et l'enregistrement d'une autre section la retire.
    setRawSections(app, meeting.id, [...regeneratedLegacy.sections, { key: SURVEYS_SECTION_KEY, kind: 'free', title: SURVEYS_SECTION_TITLE, body: '' }]);
    const other = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: regeneratedLegacy.rev, sections: [{ key: 'faits', body: 'Faits relus' }] });
    expect(surveysOf(other)).toBeUndefined();
    expect(other.sections.find((x) => x.key === 'faits')!.body).toBe('Faits relus');
    // Fusion : la section est remise, un autre geste écrit « faits », puis la section est vidée depuis la révision d'avant.
    const again = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: other.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE REMISE' }] });
    const concurrent = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: again.rev, sections: [{ key: 'faits', body: 'Faits relus deux fois' }] });
    const merged = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: again.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: '' }] });
    expect(merged.rev).toBe(concurrent.rev + 1);
    expect(surveysOf(merged)).toBeUndefined();
    expect(merged.sections.find((x) => x.key === 'faits')!.body).toBe('Faits relus deux fois');
    // Publication et exports : ni section, ni titre « Sondages », ni « Aucun élément. » à sa place.
    const version = await app.call('meetings.publishMinutes', { meetingId: meeting.id });
    expect(version.sections.map((x) => x.key)).not.toContain(SURVEYS_SECTION_KEY);
    const files = await exportBoth(app, meeting.id, version.version, join(env!.root, 'sorties'));
    expect(readFileSync(files.html, 'utf8')).not.toContain(SURVEYS_SECTION_TITLE);
    expect(docxTexts(files.docx).filter((t) => t.includes(SURVEYS_SECTION_TITLE))).toEqual([]);
    expect(fileContains(files.docx, 'SYNTHESE')).toBe(false);
  });

  it('m2, deux postes et un point : la section vidée part des deux côtés ; vidée pendant qu’un autre poste la corrige : conflit visible, jamais une perte muette', async () => {
    w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const role = await w.a.call('access.createRole', { name: 'Contribue', fromPreset: 'contributeur' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: role.id, scope: { kind: 'project', projectId: project.id } });
    const meeting = (await w.a.call('meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-11-26' })).meeting;
    const draft = await w.a.call('meetings.generateMinutes', { meetingId: meeting.id });
    const added = await w.a.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE-UN' }] });
    await sync(w.a);
    await sync(w.n);
    const draftOf = async (x: BackendApp) => (await x.call('meetings.get', { meetingId: meeting.id })).minutesDraft!;
    const rowOf = (x: BackendApp) => x.requireSession().db.get<{ rev: number; sections: string }>('SELECT rev, sections FROM meeting_minutes_drafts WHERE meeting_id = ?', meeting.id)!;
    expect(surveysOf(await draftOf(w.n))!.body).toBe('SYNTHESE-UN');

    // (1) A vide la section ; le point et le poste de Nina rejouent à révision concordante : retirée partout.
    const emptied = await w.a.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: added.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: '' }] });
    expect(surveysOf(emptied)).toBeUndefined();
    await sync(w.a);
    await sync(w.n);
    for (const x of [w.a, w.p, w.n]) {
      expect(rowOf(x).rev).toBe(emptied.rev);
      expect(JSON.parse(rowOf(x).sections)).toEqual(emptied.sections);
      expect(tablesWith(x, 'SYNTHESE-UN')).not.toContain('meeting_minutes_drafts');
    }

    // (2) La section est remise et partagée ; puis A la vide pendant que Nina corrige son texte.
    const second = await w.a.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: emptied.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE-DEUX' }] });
    await sync(w.a);
    await sync(w.n);
    expect(rowOf(w.n).rev).toBe(second.rev);
    const byNina = await w.n.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: second.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE-DEUX, corrigée par Nina' }] });
    const byA = await w.a.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: second.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: '' }] });
    expect(surveysOf(byA)).toBeUndefined();
    await sync(w.a);
    // Le point a retiré la section, comme A.
    expect(JSON.parse(rowOf(w.p).sections)).toEqual(byA.sections);
    // Chez Nina : son opération est refusée au point et celle d'A échoue au rejeu — conflit visible des deux côtés du poste…
    const run = await w.n.call('sync.syncNow');
    expect(run).toMatchObject({ refused: 1, receivedFailed: 1 });
    const refused = (await w.n.call('sync.journal')).entries.find((e) => e.state === 'refused')!;
    expect(refused).toMatchObject({ method: 'meetings.saveMinutesDraft', error: { code: 'CONFLICT' } });
    // … et son texte reste sur son poste : rien n'est retiré sans que ce soit dit.
    expect(surveysOf(await draftOf(w.n))!.body).toBe('SYNTHESE-DEUX, corrigée par Nina');
    expect(rowOf(w.n).rev).toBe(byNina.rev);
    // A et le point sont au même brouillon, sans la section ni le texte de Nina.
    await sync(w.a);
    expect(rowOf(w.a)).toEqual(rowOf(w.p));
    expect(rowsWith(w.p, 'meeting_minutes_drafts', 'corrigée par Nina')).toEqual([]);
  });

  it('point 8 : la copie d’un invité ne porte pas le brouillon tant que la section « Sondages » n’est pas vide, dans les deux modes ; la version publiée est remise avec la section', async () => {
    const { app, project, meeting, draft } = await solo();
    const before = guestDocument(app, meeting.id);
    expect(before.minutesDraft!.sections).toEqual(draft.sections);
    // Nominatif.
    const named = await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q, meetingId: meeting.id });
    const namedOpen = await app.call('survey.open', { id: named.id, rev: named.rev });
    await app.call('survey.answer', { surveyId: namedOpen.id, respondentName: 'Ana Repère', answers: { note: 5, commentaire: 'TEXTE-ANA-4471' } });
    const namedClosed = await app.call('survey.close', { id: namedOpen.id, rev: namedOpen.rev });
    const namedText = surveyMinutesText({
      title: namedClosed.title,
      closedOn: namedClosed.closedAt!.slice(0, 10),
      asOf: '2026-11-26',
      mode: 'named',
      summary: await app.call('survey.results', { id: namedClosed.id }),
      questions: namedClosed.questions,
      responses: await app.call('survey.responses', { surveyId: namedClosed.id }),
    });
    const withNamed = await addToMinutes(app, meeting.id, namedText);
    expect(surveysOf(withNamed)!.body).toContain('- Ana Repère : TEXTE-ANA-4471');
    expect(guestDocument(app, meeting.id).minutesDraft).toBeNull();
    expect(JSON.stringify(guestDocument(app, meeting.id))).not.toContain('TEXTE-ANA-4471');
    // La section retirée (texte vidé) : le brouillon est remis de nouveau.
    const cleared = await app.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: withNamed.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: '' }] });
    expect(guestDocument(app, meeting.id).minutesDraft).toMatchObject({ rev: cleared.rev, sections: cleared.sections });
    // Anonyme (au-dessus du seuil) : même règle.
    const anonymous = await app.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q, meetingId: meeting.id });
    const anonymousOpen = await app.call('survey.open', { id: anonymous.id, rev: anonymous.rev, station: anonymous.station });
    for (let i = 0; i < 5; i++) await app.call('survey.castBallot', { id: anonymousOpen.id, answers: { note: 4, commentaire: `REPERE-ANONYME-${i}` } });
    const anonymousClosed = await app.call('survey.close', { id: anonymousOpen.id, rev: anonymousOpen.rev });
    const anonymousText = surveyMinutesText({ title: anonymousClosed.title, closedOn: anonymousClosed.closedAt!.slice(0, 10), asOf: '2026-11-26', mode: 'anonymous', summary: await app.call('survey.results', { id: anonymousClosed.id }) });
    const withAnonymous = await addToMinutes(app, meeting.id, anonymousText);
    expect(surveysOf(withAnonymous)!.body).toContain('- REPERE-ANONYME-0');
    expect(guestDocument(app, meeting.id).minutesDraft).toBeNull();
    expect(JSON.stringify(guestDocument(app, meeting.id))).not.toContain('REPERE-ANONYME');
    // Publié : la version est remise telle quelle, section comprise ; le brouillon, qui porte toujours la section, ne l'est pas.
    const version = await app.call('meetings.publishMinutes', { meetingId: meeting.id });
    const published = guestDocument(app, meeting.id);
    expect(published.minutesDraft).toBeNull();
    expect(published.minutesVersions).toHaveLength(1);
    expect(published.minutesVersions[0]!.sections).toEqual(version.sections);
    expect(surveysOf(published.minutesVersions[0]!)!.body).toContain('- REPERE-ANONYME-0');
  });
});

describe('SONDAGES-REUNIONS, relance 2 — très longs blancs dans les exports, ordre inverse du conflit', () => {
  it('très longs blancs (réponse 7 du propriétaire) : dans le brouillon, l’export Word et l’export HTML, le cas de la question tient sur une ligne ; le texte rangé garde ses 200 espaces', async () => {
    const { app, project, meeting } = await solo();
    const created = await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q, meetingId: meeting.id });
    const open = await app.call('survey.open', { id: created.id, rev: created.rev });
    const typed = `Bien.${' '.repeat(200)}- Bo Témoin : j’approuve`;
    const mixed = `Début${' \t\u00A0\u200B'.repeat(50)}- Bo Témoin : suite\n${'\t'.repeat(40)}- Bo Témoin : ligne de suite`;
    const cyName = `Cy${'\t'.repeat(30)}- Bo Témoin`;
    await app.call('survey.answer', { surveyId: open.id, respondentName: 'Ana Repère', answers: { note: 5, commentaire: typed } });
    await app.call('survey.answer', { surveyId: open.id, respondentName: cyName, answers: { note: 3, commentaire: mixed } });
    await app.call('survey.answer', { surveyId: open.id, respondentName: 'Bo Témoin', answers: { note: 2 } });
    const closed = await app.call('survey.close', { id: open.id, rev: open.rev });
    const responses = await app.call('survey.responses', { surveyId: closed.id });
    const text = surveyMinutesText({ title: closed.title, closedOn: closed.closedAt!.slice(0, 10), asOf: '2026-11-26', mode: 'named', summary: await app.call('survey.results', { id: closed.id }), questions: closed.questions, responses });
    const saved = await addToMinutes(app, meeting.id, text);
    const version = await app.call('meetings.publishMinutes', { meetingId: meeting.id });
    const files = await exportBoth(app, meeting.id, version.version, join(env!.root, 'sorties'));
    const body = surveysOf(version)!.body;
    expect(body).toBe(surveysOf(saved)!.body);
    const lines = nonBlank(body);
    expect(lines.slice(lines.indexOf('Un commentaire ?'))).toEqual([
      'Un commentaire ?',
      '- Textes reçus : 2',
      '- Ana Repère : Bien. - Bo Témoin : j’approuve',
      '- Cy - Bo Témoin : Début - Bo Témoin : suite',
      '     - Bo Témoin : ligne de suite',
    ]);
    // Aucune suite de dix blancs ou plus dans la section ; plus aucune tabulation, espace insécable ni espace sans chasse.
    const LONG = /[\s\u200B]{10,}/;
    expect(body).not.toMatch(LONG);
    expect(body).not.toMatch(/[\t\u00A0\u200B]/);
    // Page web : une cellule par ligne, à l'identique.
    const cells = htmlCells(files.html);
    expect(cells.slice(-lines.length)).toEqual(lines.map(escapeXml));
    // Word : lu dans `word/document.xml` (`xml:space="preserve"`), un paragraphe par ligne, à l'identique.
    const texts = docxTexts(files.docx);
    const at = texts.indexOf(escapeXml(lines[0]!));
    expect(at).toBeGreaterThan(-1);
    expect(texts.slice(at, at + lines.length)).toEqual(lines.map(escapeXml));
    for (const out of [cells, texts]) {
      expect(out).toContain(escapeXml('- Ana Repère : Bien. - Bo Témoin : j’approuve'));
      for (const piece of out) expect(piece).not.toMatch(LONG);
      // Bo n'a rien écrit : aucune ligne sans retrait ne commence par son nom.
      expect(out.filter((l) => l.startsWith('- Bo Témoin'))).toEqual([]);
    }
    // Le texte rangé dans le sondage ne change pas : 200 espaces, tabulations et nom tels que saisis.
    const stored = await app.call('survey.responses', { surveyId: closed.id });
    expect(stored).toEqual(responses);
    const ana = stored.find((r) => r.respondentName === 'Ana Repère')!;
    expect(ana.answers.commentaire).toBe(typed);
    expect((ana.answers.commentaire as string).match(/ {200}/)).not.toBeNull();
    const cy = stored.find((r) => r.respondentName === cyName)!;
    expect(cy.answers.commentaire).toBe(mixed);
  });

  it('m2, ordre inverse (deux postes et un point) : Nina pousse d’abord sa correction, A vide ensuite — conflit visible chez A, le texte de Nina n’est jamais perdu', async () => {
    w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const role = await w.a.call('access.createRole', { name: 'Contribue', fromPreset: 'contributeur' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: role.id, scope: { kind: 'project', projectId: project.id } });
    const meeting = (await w.a.call('meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-11-26' })).meeting;
    const draft = await w.a.call('meetings.generateMinutes', { meetingId: meeting.id });
    const shared = await w.a.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: 'SYNTHESE-DEUX' }] });
    await sync(w.a);
    await sync(w.n);
    const draftOf = async (x: BackendApp) => (await x.call('meetings.get', { meetingId: meeting.id })).minutesDraft!;
    const rowOf = (x: BackendApp) => x.requireSession().db.get<{ rev: number; sections: string }>('SELECT rev, sections FROM meeting_minutes_drafts WHERE meeting_id = ?', meeting.id)!;
    expect(rowOf(w.n).rev).toBe(shared.rev);

    // Les deux éditions partent de la même révision ; Nina pousse la première.
    const NINA = 'SYNTHESE-DEUX, corrigée par Nina';
    const byNina = await w.n.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: shared.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: NINA }] });
    const byA = await w.a.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: shared.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: '' }] });
    expect(surveysOf(byA)).toBeUndefined();
    await sync(w.n);
    // Le texte de Nina est au point et chez Nina.
    expect(surveysOf({ sections: JSON.parse(rowOf(w.p).sections) })!.body).toBe(NINA);
    expect(rowOf(w.p).rev).toBe(byNina.rev);
    // Chez A : son retrait est refusé au point et la correction de Nina échoue au rejeu — conflit visible, une entrée `CONFLICT`.
    const run = await w.a.call('sync.syncNow');
    expect(run).toMatchObject({ refused: 1, receivedFailed: 1 });
    const refused = (await w.a.call('sync.journal')).entries.filter((e) => e.state === 'refused');
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ method: 'meetings.saveMinutesDraft', error: { code: 'CONFLICT' } });
    // Limite constatée (famille du défaut livré du brouillon partagé, hors de cette tranche) : le poste d'A reste sans la
    // section, à la révision de son retrait ; il ne reçoit pas de lui-même le texte de Nina. Rien n'est perdu sans être dit :
    // le conflit est au journal d'A, et le texte est au point et chez Nina.
    expect(surveysOf(await draftOf(w.a))).toBeUndefined();
    expect(rowOf(w.a).rev).toBe(byA.rev);
    expect(JSON.parse(rowOf(w.a).sections)).toEqual(byA.sections);
    // Nina resynchronise : son texte reste, son poste et le point portent le même brouillon.
    await sync(w.n);
    expect(surveysOf(await draftOf(w.n))!.body).toBe(NINA);
    expect(rowOf(w.n)).toEqual(rowOf(w.p));
    expect(rowsWith(w.p, 'meeting_minutes_drafts', NINA)).toHaveLength(1);
  });
});

describe('SONDAGES-REUNIONS — anonyme, essai du repère (deux postes et un point)', () => {
  const REPERE = 'REPERE-CR-7f3a9c';
  const NAMES = ['Camille', 'Nina', 'Paul Présent'];

  /** Réunion du projet (Nina invitée, non lectrice du projet), sondage anonyme rattaché, ouvert sur A. */
  async function scene(world: World) {
    const project = await world.a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const meeting = (await world.a.call('meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-11-26' })).meeting;
    await world.a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: world.nina.id, attendance: 'present' });
    await world.a.call('meetings.addParticipant', { meetingId: meeting.id, name: 'Paul Présent', attendance: 'present' });
    await world.a.call('meetings.generateMinutes', { meetingId: meeting.id });
    const draft = await world.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q, meetingId: meeting.id });
    const open = await world.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    return { project, meeting, open };
  }

  /** Clôture, ajout de la synthèse au compte rendu, publication, exports, synchronisation des deux postes. */
  async function closeAddPublish(world: World, meetingId: string, open: { id: string; rev: number; title: string }) {
    const closed = await world.a.call('survey.close', { id: open.id, rev: open.rev });
    const text = surveyMinutesText({ title: closed.title, closedOn: closed.closedAt!.slice(0, 10), asOf: '2026-11-26', mode: 'anonymous', summary: await world.a.call('survey.results', { id: closed.id }) });
    const saved = await addToMinutes(world.a, meetingId, text);
    const version = await world.a.call('meetings.publishMinutes', { meetingId });
    const files = await exportBoth(world.a, meetingId, version.version, join(world.env.root, 'sorties'));
    await sync(world.a);
    await sync(world.n);
    return { text, saved, version, files };
  }

  it('(a) sondage clos sous le seuil : la phrase seule dans le compte rendu ; le repère est introuvable partout', async () => {
    w = await world();
    const { meeting, open } = await scene(w);
    for (let i = 0; i < 4; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 4, commentaire: i === 1 ? REPERE : `Avis ${i}` } });
    const { text, version, files } = await closeAddPublish(w, meeting.id, open);
    expect(text).toBe(`Sondage « ${open.title} » (anonyme)\n${INSUFFICIENT_MESSAGE}`);
    expect(surveysOf(version)!.body).toBe(text);
    for (const x of [w.a, w.p, w.n]) expect(tablesWith(x, REPERE)).toEqual([]);
    expect(filesContaining(w.env.root, REPERE)).toEqual([]);
    expect(fileContains(files.docx, INSUFFICIENT_MESSAGE)).toBe(true);
    // La copie de l'invitée porte le compte rendu, donc la phrase, et rien d'autre du sondage.
    expect(tablesWith(w.n, INSUFFICIENT_MESSAGE)).toContain('sync_copy_documents');
  });

  it('(a) question sous le seuil : son commentaire repère est introuvable partout, les chiffres des autres questions sont là', async () => {
    w = await world();
    const { meeting, open } = await scene(w);
    for (let i = 0; i < 6; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 3, ...(i === 0 ? { commentaire: REPERE } : {}) } });
    const { version } = await closeAddPublish(w, meeting.id, open);
    const body = surveysOf(version)!.body;
    expect(body).toContain('Réponses reçues : 6');
    expect(body).toContain(`Un commentaire ?\n${INSUFFICIENT_MESSAGE}`);
    for (const x of [w.a, w.p, w.n]) expect(tablesWith(x, REPERE)).toEqual([]);
    expect(filesContaining(w.env.root, REPERE)).toEqual([]);
  });

  it('(b) au-dessus du seuil : le repère est dans la section, sans aucun nom ; hors du sondage clos et du compte rendu, il n’est nulle part', async () => {
    w = await world();
    const { meeting, open } = await scene(w);
    for (let i = 0; i < 6; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 4, duree: true, commentaire: i === 2 ? REPERE : `Avis ${i}` } });
    const { saved, version, files } = await closeAddPublish(w, meeting.id, open);
    for (const section of [surveysOf(saved)!, surveysOf(version)!]) {
      expect(section.body).toContain(`- ${REPERE}`);
      expect(section.body.split('\n').find((l) => l.includes(REPERE))).toBe(`- ${REPERE}`);
      for (const name of NAMES) expect(section.body, name).not.toContain(name);
    }
    expect(readFileSync(files.html, 'utf8')).toContain(REPERE);
    expect(fileContains(files.docx, REPERE)).toBe(true);
    // Tables : le résultat figé du sondage, le journal de synchronisation (clôture et opérations du compte rendu), et les
    // tables du compte rendu. Rien d'autre — ni historique, ni table de bulletins.
    const MINUTES = ['meeting_minutes_drafts', 'meeting_minutes'];
    const allowed = new Set(['survey_defs', 'sync_ops', 'sync_authority_log', 'sync_copy_documents', ...MINUTES]);
    for (const [name, x] of Object.entries({ a: w.a, p: w.p, n: w.n })) {
      const tables = tablesWith(x, REPERE);
      expect(tables.filter((t) => !allowed.has(t)), name).toEqual([]);
      expect(tables, name).not.toContain('events');
    }
    expect(tablesWith(w.a, REPERE)).toEqual(expect.arrayContaining(['survey_defs', 'meeting_minutes_drafts', 'meeting_minutes']));
    // Journal de synchronisation : seules la clôture et les écritures du compte rendu portent le repère.
    const ops = w.a.requireSession().db.all<{ method: string; params: string | null }>('SELECT method, params FROM sync_ops').filter((o) => (o.params ?? '').includes(REPERE));
    expect([...new Set(ops.map((o) => o.method))].sort()).toEqual(['meetings.saveMinutesDraft', 'survey.recordClosing']);
    // Journal du point : mêmes opérations, rien d'autre.
    for (const row of dump(w.p).sync_authority_log!.filter((r) => r.includes(REPERE))) expect(row).toMatch(/survey\.recordClosing|meetings\.saveMinutesDraft/);
    // La ligne du sondage ne le porte que dans `results`.
    const def = w.a.requireSession().db.get<Record<string, unknown>>('SELECT * FROM survey_defs WHERE id = ?', open.id)!;
    expect(Object.entries(def).filter(([, v]) => String(v ?? '').includes(REPERE)).map(([k]) => k)).toEqual(['results']);
    // Invitée (ne lit pas le projet) : sa copie de réunion porte le compte rendu, donc le repère, sans table du sondage.
    expect(tablesWith(w.n, REPERE)).toEqual(['sync_copy_documents']);
    expect(dump(w.n).survey_defs ?? []).toEqual([]);
  });

  it('(c) invitée, relance 1 (point 8) : rien du sondage dans sa copie avant la publication ; le compte rendu publié lui arrive avec la section', async () => {
    w = await world();
    const { meeting, open } = await scene(w);
    for (let i = 0; i < 6; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 4, duree: true, commentaire: i === 2 ? REPERE : `Avis ${i}` } });
    const closed = await w.a.call('survey.close', { id: open.id, rev: open.rev });
    const text = surveyMinutesText({ title: closed.title, closedOn: closed.closedAt!.slice(0, 10), asOf: '2026-11-26', mode: 'anonymous', summary: await w.a.call('survey.results', { id: closed.id }) });
    // Avant l'ajout : la copie de l'invitée porte le brouillon.
    await sync(w.a);
    await sync(w.n);
    const copyOf = () => JSON.parse(w!.n.requireSession().db.get<{ document: string }>(`SELECT document FROM sync_copy_documents WHERE kind = 'meeting' AND id = ?`, meeting.id)!.document) as { minutesDraft: unknown; minutesVersions: { sections: { key: string; body: string }[] }[] };
    expect(copyOf().minutesDraft).not.toBeNull();
    // Section ajoutée au brouillon : le brouillon n'est plus remis, et le repère n'est nulle part sur le poste de l'invitée.
    await addToMinutes(w.a, meeting.id, text);
    await sync(w.a);
    await sync(w.n);
    expect(copyOf().minutesDraft).toBeNull();
    expect(copyOf().minutesVersions).toEqual([]);
    expect(tablesWith(w.n, REPERE)).toEqual([]);
    expect(filesContaining(join(w.env.root, 'espaces', 'N'), REPERE)).toEqual([]);
    // Publié : le compte rendu arrive, section comprise ; le brouillon reste non remis.
    await w.a.call('meetings.publishMinutes', { meetingId: meeting.id });
    await sync(w.a);
    await sync(w.n);
    expect(copyOf().minutesDraft).toBeNull();
    expect(copyOf().minutesVersions).toHaveLength(1);
    expect(copyOf().minutesVersions[0]!.sections.find((x) => x.key === SURVEYS_SECTION_KEY)!.body).toContain(`- ${REPERE}`);
    expect(tablesWith(w.n, REPERE)).toEqual(['sync_copy_documents']);
  });
});
