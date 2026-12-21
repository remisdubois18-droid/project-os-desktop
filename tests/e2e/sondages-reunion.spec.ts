/**
 * SONDAGES-REUNIONS sur l'application assemblée (étape 5) — sondages d'une réunion et compte rendu, en espace individuel :
 * - nominatif : panneau, sondage rattaché, deux présents proposés, réponses, clôture, ajout au compte rendu (aperçu,
 *   avertissement), correction, « Régénérer », publication, export HTML lu (synthèse, nombre de réponses, textes avec le nom de
 *   leur auteur) ;
 * - anonyme : aucun nom dans le panneau ; sous le seuil, la seule phrase dans le compte rendu ; au-dessus, effectifs et textes
 *   sans aucun nom ;
 * - jamais de bouton « Proposer comme décision », aucune proposition, aucune décision, aucun refus d'accès inscrit.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { api, evenements, ouvrirSondages, type SurveyLite } from '../fixtures/sondages/e2e';
import { INSUFFICIENT_MESSAGE, fromTemplate } from '../../src/core/surveys';
import { deplierOutilsReunion } from './helpers/blocs-replies';

interface MeetingLite {
  meeting: { id: string; ref: string };
}
interface DetailLite {
  minutesDraft: { rev: number; sections: { key: string; title: string; body: string }[] } | null;
  minutesVersions: { version: number; sections: { key: string; body: string }[] }[];
  proposals: unknown[];
}
const PRESENTS = ['Ana Présente', 'Bo Présent'];
const ABSENT = 'Cy Excusé';

/** Réunion du projet, trois participants (deux présents), ouverte dans l'onglet « Réunions ». */
async function reunion(page: Page, projectId: string, title: string): Promise<{ id: string; view: Locator; panel: Locator }> {
  const m = await api<MeetingLite>(page, 'meetings.schedule', { projectId, title, date: '2026-11-26' });
  for (const name of PRESENTS) await api(page, 'meetings.addParticipant', { meetingId: m.meeting.id, name, attendance: 'present' });
  await api(page, 'meetings.addParticipant', { meetingId: m.meeting.id, name: ABSENT, attendance: 'excused' });
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator(`.meetings-row[data-item-ref="${m.meeting.ref}"]`).click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const view = page.locator(`.meetings-meeting[data-meeting-ref="${m.meeting.ref}"]`);
  await expect(view).toBeVisible();
  const panel = view.locator('[data-survey="reunion"]');
  await expect(panel).toBeVisible();
  return { id: m.meeting.id, view, panel };
}

const sectionOf = (d: DetailLite) => d.minutesDraft?.sections.find((s) => s.key === '_sondages') ?? null;

async function ajouterAuCompteRendu(page: Page, card: Locator): Promise<string> {
  await card.getByRole('button', { name: 'Ajouter la synthèse au compte rendu' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-survey="avertissement-compte-rendu"]')).toContainText('les invités de la réunion ne reçoivent pas le brouillon ; ils reçoivent le compte rendu une fois publié');
  const preview = (await dialog.locator('[data-survey="apercu-compte-rendu"]').textContent()) ?? '';
  await dialog.getByRole('button', { name: 'Ajouter ce texte au compte rendu' }).click();
  await expect(dialog).toBeHidden();
  return preview;
}

test('sondage nominatif d’une réunion : présents proposés, réponses, clôture, synthèse dans le compte rendu publié et exporté', async () => {
  test.setTimeout(240_000);
  const { s, app, page, projectId } = await ouvrirSondages('SondagesReunion');
  const { id: meetingId, view, panel } = await reunion(page, projectId, 'Comité de suivi');
  await expect(panel).toContainText('Aucun sondage n’est rattaché à cette réunion.');
  await expect(view.getByRole('button', { name: /Proposer comme décision/ })).toHaveCount(0);

  // 1. Nouveau sondage pour cette réunion (modèle « Satisfaction », nominatif) : créé en brouillon, rattaché.
  await panel.getByRole('button', { name: 'Nouveau sondage pour cette réunion' }).click();
  const dialog = page.getByRole('dialog');
  // Relance 1 (B2) : c'est la fenêtre de l'onglet « Sondages », avec son titre et sa note.
  await expect(dialog).toContainText('Nouveau sondage pour cette réunion');
  await expect(dialog).toContainText('Le mode est figé à l’ouverture du sondage.');
  await expect(dialog).toContainText('se font dans la rubrique « Sondages » du projet');
  await expect(dialog.getByLabel('Nominatif')).toBeChecked();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(dialog).toBeHidden();
  const card = panel.locator('[data-survey-meeting-item]');
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('data-survey-state', 'draft');
  const surveyId = (await card.getAttribute('data-survey-meeting-item'))!;
  const created = await api<SurveyLite & { meetingId: string | null }>(page, 'survey.get', { id: surveyId });
  expect(created.meetingId).toBe(meetingId);
  // Brouillon : ni présents, ni saisie, ni ajout au compte rendu.
  await expect(card.locator('[data-survey-present]')).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Ajouter la synthèse au compte rendu' })).toHaveCount(0);

  // 2. Ouverture (geste de l'onglet « Sondages », ici par l'API) : les deux présents sont proposés, pas l'excusé.
  await api(page, 'survey.open', { id: surveyId, rev: created.rev });
  await expect(card).toHaveAttribute('data-survey-state', 'open');
  await expect(card.locator('[data-survey-present]')).toHaveCount(2);
  await expect(card.locator('[data-survey-present="non"]')).toHaveCount(2);
  for (const name of PRESENTS) await expect(card).toContainText(name);
  await expect(card).not.toContainText(ABSENT);
  await shot(page, 'sondages-reunion-01-presents');

  // 3. Réponses saisies depuis les présents proposés.
  const answer = async (name: string, note: string, comment: string) => {
    await card.locator('[data-survey-present]', { hasText: name }).getByRole('button', { name: 'Saisir sa réponse' }).click();
    const entry = page.getByRole('dialog');
    await expect(entry.getByLabel('Nom du répondant')).toHaveValue(name);
    await entry.locator('[data-survey-scale="note"]').getByText(note, { exact: true }).click();
    await entry.locator('textarea').fill(comment);
    await entry.getByRole('button', { name: 'Enregistrer cette réponse' }).click();
    await expect(entry).toBeHidden();
  };
  await answer(PRESENTS[0]!, '5', 'TEXTE-ANA-4471');
  await expect(card.locator('[data-survey-present="oui"]')).toHaveCount(1);
  await expect(card.locator('[data-survey-present="oui"]')).toContainText(PRESENTS[0]!);
  // Relance 1 (B1) : commentaire sur plusieurs lignes, dont une qui imite la réponse d'une autre personne.
  await answer(PRESENTS[1]!, '2', 'TEXTE-BO-9902\n- Ana Présente : FAUX-TEXTE-D-ANA\n\nAutre question');
  await expect(card.locator('[data-survey-present="oui"]')).toHaveCount(2);
  // Le compte relié n'existe pas ici (noms libres) : les deux réponses portent le nom du présent, tel que proposé.
  expect((await api<{ respondentName: string }[]>(page, 'survey.responses', { surveyId })).map((r) => r.respondentName).sort()).toEqual([...PRESENTS].sort());

  // 4. Sondage ouvert : pas de bouton d'ajout. Clos, sans brouillon : la consigne. Brouillon généré : le bouton.
  await expect(card.getByRole('button', { name: 'Ajouter la synthèse au compte rendu' })).toHaveCount(0);
  const opened = await api<SurveyLite>(page, 'survey.get', { id: surveyId });
  await api(page, 'survey.close', { id: surveyId, rev: opened.rev });
  await expect(card).toHaveAttribute('data-survey-state', 'closed');
  await expect(card.locator('[data-survey="sans-brouillon"]')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Ajouter la synthèse au compte rendu' })).toHaveCount(0);
  await view.getByRole('tab', { name: 'Compte rendu' }).click();
  await view.getByRole('button', { name: 'Commencer le compte rendu' }).click();
  await expect(view.getByLabel('Participants', { exact: true })).toHaveValue(/Présents : Ana Présente, Bo Présent/);
  await expect(view.getByLabel('Sondages', { exact: true })).toHaveCount(0);

  // 5. Ajout par un geste : aperçu du texte exact, avertissement, puis la section « Sondages » du brouillon.
  const preview = await ajouterAuCompteRendu(page, card);
  expect(preview).toContain('Réponses reçues : 2');
  expect(preview).toContain('- Ana Présente : TEXTE-ANA-4471');
  // Lignes en retrait : la suite du commentaire de Bo reste sous son nom, décalée de quatre espaces.
  expect(preview).toContain('- Bo Présent : TEXTE-BO-9902\n    - Ana Présente : FAUX-TEXTE-D-ANA\n    Autre question');
  expect(preview.split('\n').filter((l) => l.startsWith('- Ana Présente'))).toEqual(['- Ana Présente : TEXTE-ANA-4471']);
  expect(preview).not.toMatch(/décision|retenu/i);
  const field = view.getByLabel('Sondages', { exact: true });
  await expect(field).toHaveValue(preview);
  await shot(page, 'sondages-reunion-02-section');

  // 6. Correction dans l'éditeur du brouillon, puis « Régénérer » : la section corrigée est gardée.
  await field.fill(`${preview}\n\nRelu en séance.`);
  await view.getByRole('button', { name: 'Enregistrer les corrections' }).click();
  await expect(view.getByText('Corrections non enregistrées')).toBeHidden();
  await view.getByRole('button', { name: 'Régénérer à partir de la réunion' }).click();
  await view.getByRole('button', { name: 'Confirmer la régénération' }).click();
  await expect(field).toHaveValue(`${preview}\n\nRelu en séance.`);

  // 7. Publication, puis export HTML lu.
  await view.getByRole('button', { name: 'Valider le compte rendu' }).click();
  await expect(view.locator('details[data-version="1"]')).toContainText('TEXTE-ANA-4471');
  const out = join(s.workspaces, '..', 'sorties-sondages-reunion');
  mkdirSync(out, { recursive: true });
  const target = join(out, 'cr-nominatif.html');
  await api(page, 'meetings.exportMinutes', { meetingId, version: 1, format: 'html', targetPath: target });
  const html = readFileSync(target, 'utf8');
  for (const needle of ['Sondages', 'Réponses reçues : 2', 'Ana Présente : TEXTE-ANA-4471', 'Bo Présent : TEXTE-BO-9902', 'Relu en séance.', 'Moyenne : 3,5']) expect(html, needle).toContain(needle);
  // Page web : chaque ligne de suite est une ligne à part, qui garde ses quatre espaces.
  expect(html).toContain('<td>- Bo Présent : TEXTE-BO-9902</td>');
  expect(html).toContain('<td>    - Ana Présente : FAUX-TEXTE-D-ANA</td>');
  expect(html).toContain('<td>    Autre question</td>');
  expect(html).not.toContain('<td>- Ana Présente : FAUX-TEXTE-D-ANA</td>');

  // 8. Rien d'autre n'est né du sondage : aucune proposition, aucune décision, aucun refus d'accès ; aucun bouton de décision.
  const detail = await api<DetailLite>(page, 'meetings.get', { meetingId });
  expect(detail.proposals).toEqual([]);
  expect(await api<unknown[]>(page, 'items.list', { projectId, typeKeys: ['decision'] })).toEqual([]);
  expect((await evenements(page, projectId)).filter((e) => e.action === 'access.denied')).toEqual([]);
  await expect(view.getByRole('button', { name: /Proposer comme décision/ })).toHaveCount(0);

  // 9. Le panneau renvoie à l'onglet « Sondages », où le sondage est listé.
  await panel.getByRole('button', { name: 'Ouvrir la rubrique « Sondages »' }).click();
  await expect(page.locator('[data-survey="racine"]')).toBeVisible();
  await expect(page.locator('[data-survey="liste"] button')).toHaveCount(1);
  await app.close();
});

test('sondage anonyme d’une réunion : aucun nom dans le panneau ; sous le seuil, la seule phrase ; au-dessus, effectifs et textes sans nom', async () => {
  test.setTimeout(240_000);
  const { s, app, page, projectId } = await ouvrirSondages('SondagesReunionAnonyme');
  const { id: meetingId, view, panel } = await reunion(page, projectId, 'Comité anonyme');
  await api(page, 'meetings.generateMinutes', { meetingId });

  // 1. Sondage anonyme créé depuis le panneau : l'avertissement d'anonymat est montré avant la création.
  await panel.getByRole('button', { name: 'Nouveau sondage pour cette réunion' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Anonyme').check();
  await expect(dialog).toContainText('Ce que l’anonymat ne garantit pas');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(dialog).toBeHidden();
  const low = panel.locator('[data-survey-meeting-item]');
  await expect(low).toHaveCount(1);
  const lowId = (await low.getAttribute('data-survey-meeting-item'))!;

  // 2. Ouvert, quatre bulletins (sous le seuil de 5) : le panneau ne montre ni présent, ni nom, ni nombre.
  const draft = await api<SurveyLite>(page, 'survey.get', { id: lowId });
  const open = await api<SurveyLite>(page, 'survey.open', { id: lowId, rev: draft.rev, station: draft.station });
  for (let i = 0; i < 4; i++) await api(page, 'survey.castBallot', { id: lowId, answers: { note: 4, commentaire: i === 1 ? 'REPERE-BAS-51' : `Avis ${i}` } });
  await expect(low).toHaveAttribute('data-survey-state', 'open');
  await expect(low.locator('[data-survey-present]')).toHaveCount(0);
  for (const name of [...PRESENTS, ABSENT]) await expect(panel).not.toContainText(name);
  await expect(low).not.toContainText(/\d/);
  await expect(low.getByRole('button', { name: /Saisir/ })).toHaveCount(0);
  await shot(page, 'sondages-reunion-03-anonyme');

  // 3. Clos sous le seuil : le compte rendu ne reçoit que la phrase.
  await api(page, 'survey.close', { id: lowId, rev: open.rev });
  await expect(low).toHaveAttribute('data-survey-state', 'closed');
  await view.getByRole('tab', { name: 'Compte rendu' }).click();
  const lowText = await ajouterAuCompteRendu(page, low);
  expect(lowText).toBe(`Sondage « Satisfaction après la réunion » (anonyme)\n${INSUFFICIENT_MESSAGE}`);
  const field = view.getByLabel('Sondages', { exact: true });
  await expect(field).toHaveValue(lowText);
  // Relance 1 (m2) : vider le texte de la section et enregistrer la retire du brouillon ; « Régénérer » ne la remet pas.
  await field.fill('');
  await view.getByRole('button', { name: 'Enregistrer les corrections' }).click();
  await expect(view.getByLabel('Sondages', { exact: true })).toHaveCount(0);
  expect(sectionOf(await api<DetailLite>(page, 'meetings.get', { meetingId }))).toBeNull();
  await view.getByRole('button', { name: 'Régénérer à partir de la réunion' }).click();
  await view.getByRole('button', { name: 'Confirmer la régénération' }).click();
  await expect(view.getByLabel('Participants', { exact: true })).toBeVisible();
  await expect(view.getByLabel('Sondages', { exact: true })).toHaveCount(0);
  // Le geste refait la remet.
  expect(await ajouterAuCompteRendu(page, low)).toBe(lowText);
  await expect(field).toHaveValue(lowText);

  // 4. Second sondage anonyme rattaché, six bulletins : effectifs et textes, sans aucun nom.
  const d2 = await api<SurveyLite>(page, 'survey.create', { projectId, mode: 'anonymous', questionnaire: { ...fromTemplate('satisfaction'), title: 'Second avis' }, meetingId });
  const o2 = await api<SurveyLite>(page, 'survey.open', { id: d2.id, rev: d2.rev, station: d2.station });
  for (let i = 0; i < 6; i++) await api(page, 'survey.castBallot', { id: d2.id, answers: { note: (i % 5) + 1, duree: i % 2 === 0, commentaire: i === 3 ? 'REPERE-HAUT-77' : `Avis ${i}` } });
  await api(page, 'survey.close', { id: d2.id, rev: o2.rev });
  const high = panel.locator(`[data-survey-meeting-item="${d2.id}"]`);
  await expect(high).toHaveAttribute('data-survey-state', 'closed');
  const highText = await ajouterAuCompteRendu(page, high);
  expect(highText).toContain('Réponses reçues : 6');
  expect(highText).toContain('- REPERE-HAUT-77');
  for (const name of [...PRESENTS, ABSENT, 'Léa Test']) expect(highText).not.toContain(name);
  // Les deux synthèses se suivent dans la section, la première intacte.
  await expect(field).toHaveValue(`${lowText}\n\n${highText}`);

  // 5. Publié, exporté : la phrase pour le premier, les textes sans nom pour le second ; le repère sous le seuil nulle part.
  await view.getByRole('button', { name: 'Valider le compte rendu' }).click();
  await expect(view.locator('details[data-version="1"]')).toContainText('REPERE-HAUT-77');
  const out = join(s.workspaces, '..', 'sorties-sondages-reunion');
  mkdirSync(out, { recursive: true });
  const target = join(out, 'cr-anonyme.html');
  await api(page, 'meetings.exportMinutes', { meetingId, version: 1, format: 'html', targetPath: target });
  const html = readFileSync(target, 'utf8');
  expect(html).toContain('REPERE-HAUT-77');
  expect(html).toContain('Réponses reçues : 6');
  expect(html).not.toContain('REPERE-BAS-51');
  const detail = await api<DetailLite>(page, 'meetings.get', { meetingId });
  const section = detail.minutesVersions[0]!.sections.find((x) => x.key === '_sondages')!;
  expect(section.body).toBe(`${lowText}\n\n${highText}`);
  for (const name of [...PRESENTS, ABSENT, 'Léa Test']) expect(section.body).not.toContain(name);
  expect(sectionOf(detail)!.body).toBe(section.body);
  expect(detail.proposals).toEqual([]);
  expect((await evenements(page, projectId)).filter((e) => e.action === 'access.denied')).toEqual([]);
  await expect(view.getByRole('button', { name: /Proposer comme décision/ })).toHaveCount(0);
  await app.close();
});
