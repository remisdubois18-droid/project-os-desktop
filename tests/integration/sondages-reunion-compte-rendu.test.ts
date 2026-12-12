/**
 * SONDAGES-REUNIONS, étape 4 — section réservée « Sondages » du brouillon du compte rendu (accord SR-D1 ; D-263).
 * - la clé absente `_sondages` n'est admise par `meetings.saveMinutesDraft` qu'à révision concordante ; elle est alors ajoutée
 *   en fin de brouillon ; sinon `CONFLICT`, jamais un ajout par la fusion ni par un rejeu divergent ;
 * - la section est corrigeable, gardée au « Régénérer », publiée, présente dans les exports HTML et Word ;
 * - nominatif : chaque texte avec le nom de son auteur.
 * (Les essais du rejeu, des deux postes et du point, et de la copie des invités ont été retirés avec le mode équipe, D-313.)
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ZipReader } from '../../src/backend/util/zip';
import type { MinutesDraft } from '../../src/core/contracts/api/meetings';
import { escapeXml } from '../../src/core/documents/xml';
import { SURVEYS_SECTION_KEY, SURVEYS_SECTION_TITLE } from '../../src/core/meetings/minutes';
import { fromTemplate, surveyMinutesText } from '../../src/core/surveys';
import { fileContains } from '../fixtures/sondages/fichiers';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const Q = fromTemplate('satisfaction');
const RELOAD = 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.';
const surveysOf = (draft: Pick<MinutesDraft, 'sections'>) => draft.sections.find((s) => s.key === SURVEYS_SECTION_KEY);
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
const setRawSections = (app: BackendApp, meetingId: string, sections: unknown[]) =>
  app.requireSession().db.run('UPDATE meeting_minutes_drafts SET sections = ? WHERE meeting_id = ?', JSON.stringify(sections), meetingId);

describe('SONDAGES-REUNIONS, relance 1 — lignes en retrait, section vidée', () => {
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
});

describe('SONDAGES-REUNIONS, relance 2 — très longs blancs dans les exports', () => {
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

});
